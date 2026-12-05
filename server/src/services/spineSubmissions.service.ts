import { randomUUID } from "node:crypto";
import { getSupabase, getUserSupabase, throwDatabaseError } from "../config/supabase";
import Book from "../models/book.model";
import type { AppUser } from "../types/auth.types";
import type { SpineSubmissionRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { sniffImage } from "../utils/image";
import { numericId, objectBody, textField } from "../utils/input";
import { namesOf } from "./shelf.service";
import { contentTypeOf, getSpineStorage } from "./storage.service";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const NOT_FOUND = "책등 사진 제보를 찾을 수 없습니다.";

async function present(rows: SpineSubmissionRow[]) {
  if (!rows.length) return [];
  const [books, names] = await Promise.all([
    getSupabase().from("books").select("id,title,author,color").in("id", [...new Set(rows.map((row) => Number(row.book_id)))]),
    namesOf(rows.map((row) => row.submitter_id)),
  ]);
  if (books.error) throwDatabaseError(books.error);
  const bookById = new Map((books.data ?? []).map((row) => [Number(row.id), row]));
  return rows.map((row) => {
    const book = bookById.get(Number(row.book_id));
    return {
      id: Number(row.id),
      status: row.status,
      rejectReason: row.reject_reason,
      widthPx: row.width_px,
      heightPx: row.height_px,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
      submitterName: names.get(row.submitter_id) ?? "독자",
      book: book
        ? { id: Number(book.id), title: book.title, author: book.author, color: book.color }
        : { id: Number(row.book_id), title: "(삭제된 책)", author: "", color: "#8a8f98" },
    };
  });
}

// 책등 사진 올리기.
//   - 형식은 파일 내용으로 확인합니다(jpeg·png·webp만). 보낸 Content-Type이나 파일 이름은 믿지 않습니다.
//   - 저장 경로와 파일 이름은 서버가 정합니다(<책 번호>/<무작위 UUID>.<확장자>).
//   - 제보 행은 요청자의 토큰으로 넣으므로 "내 책장에 꽂은, 책등 사진이 없는 책"인지는 RLS가 판단합니다.
export async function createSubmission(rawBookId: unknown, body: unknown, user: AppUser, accessToken: string) {
  const bookId = numericId(rawBookId);
  if (!Buffer.isBuffer(body) || body.length === 0)
    throw new HttpError(415, "jpeg, png, webp 사진 파일만 올릴 수 있습니다.");
  if (body.length > MAX_IMAGE_BYTES) throw new HttpError(413, "사진은 5MB 이하만 올릴 수 있습니다.");
  const image = sniffImage(body);
  if (!image) throw new HttpError(415, "jpeg, png, webp 사진 파일만 올릴 수 있습니다.");
  if (image.height < 300 || image.height / image.width < 2)
    throw new HttpError(400, "책등 사진은 세로로 긴 사진이어야 합니다(세로가 가로의 2배 이상, 세로 300px 이상).");

  const book = await getSupabase().from("books").select("id,has_spine").eq("id", bookId).maybeSingle();
  if (book.error) throwDatabaseError(book.error);
  if (!book.data) throw new HttpError(404, "책을 찾을 수 없습니다.");
  if (book.data.has_spine) throw new HttpError(409, "이 책에는 이미 책등 사진이 있습니다.");

  const storage = getSpineStorage();
  const imagePath = `${bookId}/${randomUUID()}.${image.ext}`;
  await storage.savePending(imagePath, body, image.mime);
  const { data, error } = await getUserSupabase(accessToken)
    .from("spine_submissions")
    .insert({
      book_id: bookId,
      submitter_id: user.id,
      image_path: imagePath,
      width_px: image.width,
      height_px: image.height,
    })
    .select("*")
    .single();
  if (error) {
    // 제보 행을 만들지 못했으면 올려 둔 파일도 지웁니다.
    await storage.removePending(imagePath).catch(() => undefined);
    if (error.code === "23505")
      throw new HttpError(409, "이 책에는 이미 심사를 기다리는 내 제보가 있습니다.");
    if (error.code === "42501")
      throw new HttpError(403, "내 책장에 꽂아 둔, 책등 사진이 없는 책에만 사진을 올릴 수 있습니다.");
    throwDatabaseError(error);
  }
  return (await present([data!]))[0];
}

export async function listMySubmissions(user: AppUser, accessToken: string) {
  const { data, error } = await getUserSupabase(accessToken)
    .from("spine_submissions")
    .select("*")
    .eq("submitter_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return present(data ?? []);
}

// 관리자용 전체 목록
export async function listSubmissions(status: unknown) {
  if (status !== undefined && !["pending", "approved", "rejected"].includes(String(status)))
    throw new HttpError(400, "제보 상태가 올바르지 않습니다.");
  let request = getSupabase().from("spine_submissions").select("*");
  if (typeof status === "string") request = request.eq("status", status as SpineSubmissionRow["status"]);
  const { data, error } = await request.order("created_at", { ascending: false }).limit(300);
  if (error) throwDatabaseError(error);
  return present(data ?? []);
}

async function findSubmission(id: number) {
  const { data, error } = await getSupabase().from("spine_submissions").select("*").eq("id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, NOT_FOUND);
  return data;
}

// 제보 사진 보기. 심사 중인 사진은 공개 주소가 없고, 제보자 본인과 관리자만 이 경로로 받습니다.
// 그 밖의 사람에게는 제보가 있는지조차 알려 주지 않습니다(404).
export async function readSubmissionImage(id: string, user: AppUser) {
  const submission = await findSubmission(numericId(id));
  if (submission.submitter_id !== user.id && user.userType !== "admin") throw new HttpError(404, NOT_FOUND);
  const bytes = await getSpineStorage().readPending(submission.image_path);
  if (!bytes) throw new HttpError(404, "사진 파일을 찾을 수 없습니다.");
  return { bytes, contentType: contentTypeOf(submission.image_path) };
}

// 승인: 사진을 공개 보관소로 옮긴 뒤, DB 함수 한 번(=한 트랜잭션)으로
// 책의 책등 정보 변경 + 제보 상태·처리자·시각 기록 + 같은 책의 다른 대기 제보 반려를 처리합니다.
// DB 함수가 실패하면 공개 보관소에 옮긴 사진을 다시 지웁니다.
export async function approveSubmission(id: string, reviewer: AppUser) {
  const submission = await findSubmission(numericId(id));
  const storage = getSpineStorage();
  const publishing = submission.status === "pending";
  const spineUrl = publishing
    ? await storage.publish(submission.image_path, contentTypeOf(submission.image_path))
    : "";
  const { data, error } = await getSupabase().rpc("approve_spine_submission", {
    p_submission_id: Number(submission.id),
    p_reviewer_id: reviewer.id,
    p_spine_url: spineUrl,
  });
  if (error) {
    if (publishing) await storage.unpublish(submission.image_path).catch(() => undefined);
    throwDatabaseError(error);
  }
  return Book.fromDatabase(data![0]);
}

// 반려: 대기 중인 제보만 바꿉니다(조건부 수정이라 이미 처리된 제보는 0행).
export async function rejectSubmission(id: string, body: unknown, reviewer: AppUser) {
  const input = objectBody(body);
  if (input.status !== "rejected")
    throw new HttpError(400, "반려는 status=rejected, 승인은 승인 전용 API를 사용하세요.");
  const submissionId = numericId(id);
  const { data, error } = await getSupabase()
    .from("spine_submissions")
    .update({
      status: "rejected",
      reject_reason: textField(input.reason, "reason", false, 500),
      reviewed_by: reviewer.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", submissionId)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) {
    await findSubmission(submissionId);
    throw new HttpError(409, "대기 중인 제보만 반려할 수 있습니다.");
  }
  return (await present([data]))[0];
}

// 취소·삭제: 제보자는 대기 중인 본인 제보만, 관리자는 모두(RLS 정책이 판단). 심사용 사진 파일도 지웁니다.
// 이미 승인되어 공개 보관소로 옮겨진 사진은 책이 쓰고 있으므로 그대로 둡니다.
export async function deleteSubmission(id: string, accessToken: string) {
  const submission = await findSubmission(numericId(id));
  const { data, error } = await getUserSupabase(accessToken)
    .from("spine_submissions")
    .delete()
    .eq("id", Number(submission.id))
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, "대기 중인 본인 제보만 취소할 수 있습니다.");
  await getSpineStorage().removePending(submission.image_path).catch(() => undefined);
}
