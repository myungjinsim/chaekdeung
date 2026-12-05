import { getSupabase, getUserSupabase, throwDatabaseError } from "../config/supabase";
import Book from "../models/book.model";
import type { AppUser } from "../types/auth.types";
import type { RecommendationRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numericId, objectBody, textField } from "../utils/input";
import { ensureBookByGoodsNo } from "./books.service";
import { namesOf, resolveShelfOwner } from "./shelf.service";
import { goodsNoField } from "./yes24.service";

const NOT_FOUND = "추천을 찾을 수 없습니다.";

// 추천 행에 책과 닉네임을 붙여 화면용 모양으로 바꿉니다. 이 함수는 메모를 읽어도 되는 사람
// (책장 주인, 쓴 사람, 관리자)에게 보내는 응답에만 씁니다.
async function present(rows: RecommendationRow[]) {
  if (!rows.length) return [];
  const [books, names] = await Promise.all([
    getSupabase().from("books").select("*").in("id", [...new Set(rows.map((row) => Number(row.book_id)))]),
    namesOf(rows.flatMap((row) => [row.owner_id, row.recommender_id])),
  ]);
  if (books.error) throwDatabaseError(books.error);
  const bookById = new Map((books.data ?? []).map((row) => [Number(row.id), row]));
  return rows.flatMap((row) => {
    const book = bookById.get(Number(row.book_id));
    return book
      ? [
          {
            id: Number(row.id),
            status: row.status,
            memo: row.memo,
            createdAt: row.created_at,
            decidedAt: row.decided_at,
            ownerName: names.get(row.owner_id) ?? "독자",
            recommenderName: names.get(row.recommender_id) ?? "독자",
            book: Book.fromDatabase(book),
          },
        ]
      : [];
  });
}

// 남의 책장에 책 추천을 놓고 가기.
// 대상 책장은 주인의 회원 ID로, 책은 예스24 상품번호로, 추천한 사람은 검증한 계정으로 정합니다.
// 규칙(자기 책장 불가, 이미 꽂힌 책 불가, 대기 중 중복 불가, 대기 중 3권까지)은 DB 함수가 한꺼번에 검사합니다.
export async function createRecommendation(body: unknown, user: AppUser) {
  const input = objectBody(body);
  const memo = textField(input.memo, "memo", true, 200);
  const goodsNo = goodsNoField(input.goodsNo);
  const ownerId = await resolveShelfOwner(input.ownerId);
  if (ownerId === user.id) throw new HttpError(400, "자기 책장에는 추천을 놓을 수 없습니다.");
  const book = await ensureBookByGoodsNo(goodsNo, user.id);
  const { data, error } = await getSupabase().rpc("create_recommendation", {
    p_owner_id: ownerId,
    p_recommender_id: user.id,
    p_book_id: Number(book.id),
    p_memo: memo,
  });
  if (error) throwDatabaseError(error);
  return (await present(data ?? []))[0];
}

// 내 책장에 놓여 있는(결정을 기다리는) 추천. 요청자의 토큰으로 읽습니다(RLS: 책장 주인·쓴 사람만).
export async function listReceived(user: AppUser, accessToken: string) {
  const { data, error } = await getUserSupabase(accessToken)
    .from("recommendations")
    .select("*")
    .eq("owner_id", user.id)
    .eq("status", "pending")
    .order("created_at");
  if (error) throwDatabaseError(error);
  return present(data ?? []);
}

// 내가 추천한 책과 그 상태(기다리는 중/꽂힘/돌려보냄)
export async function listSent(user: AppUser, accessToken: string) {
  const { data, error } = await getUserSupabase(accessToken)
    .from("recommendations")
    .select("*")
    .eq("recommender_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throwDatabaseError(error);
  return present(data ?? []);
}

// 책장 주인의 결정: 꽂기(shelve) 또는 돌려보내기(return).
// DB 함수 한 번(=한 트랜잭션)으로 처리하고, 주인이 맞는지는 함수가 검증한 계정 ID로 확인합니다.
export async function decideRecommendation(id: string, action: "shelve" | "return", user: AppUser) {
  const { data, error } = await getSupabase().rpc("decide_recommendation", {
    p_recommendation_id: numericId(id),
    p_owner_id: user.id,
    p_action: action,
  });
  if (error) throwDatabaseError(error);
  return (await present(data ?? []))[0];
}

async function assertExists(id: number) {
  const { data, error } = await getSupabase().from("recommendations").select("id").eq("id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, NOT_FOUND);
}

// 거두기·삭제: 쓴 사람은 대기 중인 추천만, 관리자는 모두(RLS 정책이 판단, 막히면 0행 → 403).
export async function deleteRecommendation(id: string, accessToken: string) {
  const recommendationId = numericId(id);
  await assertExists(recommendationId);
  const { data, error } = await getUserSupabase(accessToken)
    .from("recommendations")
    .delete()
    .eq("id", recommendationId)
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, "결정을 기다리는 내 추천만 거둘 수 있습니다.");
}

// 관리자용: 최근 추천 전체(메모 포함)
export async function listAllRecommendations() {
  const { data, error } = await getSupabase()
    .from("recommendations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throwDatabaseError(error);
  return present(data ?? []);
}

// 관리자용: 부적절한 메모 고치기. 요청자의 토큰으로 보내므로 관리자가 아니면 RLS가 0행으로 막습니다.
export async function updateMemo(id: string, body: unknown, accessToken: string) {
  const recommendationId = numericId(id);
  const memo = textField(objectBody(body).memo, "memo", true, 200);
  await assertExists(recommendationId);
  const { data, error } = await getUserSupabase(accessToken)
    .from("recommendations")
    .update({ memo })
    .eq("id", recommendationId)
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, "추천 메모는 관리자만 고칠 수 있습니다.");
  return (await present([data]))[0];
}
