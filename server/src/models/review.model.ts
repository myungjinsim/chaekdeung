import { dataOf, getSupabase, getUserSupabase, getVisitorSupabase } from "../config/supabase";
import type { ReviewInsert, ReviewRow } from "../types/database.types";

// reviews·review_likes 표: 감상평과 좋아요. 화면에 보내는 모양(Review)과 DB 질의를 함께 둡니다.

// 감상평. 글쓴이는 이름만 내보내고 이메일 같은 계정 정보는 내보내지 않습니다.
export default class Review {
  id: number;
  bookId: number;
  userId: string;
  authorName: string;
  body: string;
  rating: number | null;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
  book?: { id: number; title: string; author: string; color: string; coverUrl: string };

  constructor(row: ReviewRow, authorName: string) {
    this.id = Number(row.id);
    this.bookId = Number(row.book_id);
    this.userId = row.user_id;
    this.authorName = authorName;
    this.body = row.body;
    this.rating = row.rating;
    this.likeCount = Number(row.like_count);
    this.createdAt = row.created_at;
    this.updatedAt = row.updated_at;
  }

  static fromDatabase(row: ReviewRow, authorName = "독자"): Review {
    return new Review(row, authorName);
  }
}

// ── DB 질의 ──────────────────────────────────────────────────────────────────
// 공개 목록 셋은 방문자 권한으로 읽습니다. 정지된 회원의 감상평은 RLS 정책이 빼 줍니다.
export async function findRecentReviews(limit: number) {
  return dataOf(await getVisitorSupabase().from("reviews").select("*").order("created_at", { ascending: false }).limit(limit)) ?? [];
}
// 책 한 권에 모인 감상평: 좋아요 많은 순, 같으면 최신 순
export async function findReviewsOfBook(bookId: number, limit: number) {
  return (
    dataOf(
      await getVisitorSupabase()
        .from("reviews")
        .select("*")
        .eq("book_id", bookId)
        .order("like_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit),
    ) ?? []
  );
}
// 좋아요를 한 번이라도 받은 감상평: 좋아요 많은 순
export async function findPopularReviews(limit: number) {
  return (
    dataOf(
      await getVisitorSupabase()
        .from("reviews")
        .select("*")
        .gt("like_count", 0)
        .order("like_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(limit),
    ) ?? []
  );
}
export async function findReviewById(id: number) {
  return dataOf(await getSupabase().from("reviews").select("*").eq("id", id).maybeSingle());
}
// 내가 쓴 감상평 전부(요청자의 토큰으로 읽습니다). 감상평은 내 책장에 꽂은 책에만 쓸 수 있으므로
// "내 책장의 책들에 쓴 감상평"과 같은 묶음이고, 책 목록을 기다리지 않고 받을 수 있습니다.
export function findReviewsOfUser(accessToken: string, userId: string) {
  return getUserSupabase(accessToken).from("reviews").select("*").eq("user_id", userId);
}
// 내 책장의 책들에 내가 쓴 감상평(요청자의 토큰으로 읽습니다)
export function findReviewsOfUserForBooks(accessToken: string, userId: string, bookIds: number[]) {
  return getUserSupabase(accessToken).from("reviews").select("*").eq("user_id", userId).in("book_id", bookIds);
}
// 쓰기. 내 책장에 없는 책(23503)·이미 쓴 책(23505)은 서비스가 안내하도록 결과를 그대로 돌려줍니다.
export function insertReviewAs(accessToken: string, review: ReviewInsert) {
  return getUserSupabase(accessToken).from("reviews").insert(review).select("*").single();
}
// 수정·삭제는 요청자의 토큰으로 보냅니다. 본인 글도 관리자도 아니면 RLS가 막아 0행(null/false)이 됩니다.
export async function updateReviewAs(accessToken: string, id: number, fields: Partial<Pick<ReviewRow, "body" | "rating">>) {
  return dataOf(await getUserSupabase(accessToken).from("reviews").update(fields).eq("id", id).select("*").maybeSingle());
}
export async function deleteReviewAs(accessToken: string, id: number) {
  return Boolean(dataOf(await getUserSupabase(accessToken).from("reviews").delete().eq("id", id).select("id").maybeSingle()));
}
// 좋아요. 한 사람이 한 감상평에 한 번만(DB 기본 키), 자기 글에는 불가(RLS 정책).
export async function findLikedReviewIds(accessToken: string, userId: string) {
  const rows = dataOf(await getUserSupabase(accessToken).from("review_likes").select("review_id").eq("user_id", userId));
  return (rows ?? []).map((row) => Number(row.review_id));
}
export function insertLikeAs(accessToken: string, reviewId: number, userId: string) {
  return getUserSupabase(accessToken).from("review_likes").insert({ review_id: reviewId, user_id: userId });
}
export async function deleteLikeAs(accessToken: string, reviewId: number, userId: string) {
  dataOf(await getUserSupabase(accessToken).from("review_likes").delete().eq("review_id", reviewId).eq("user_id", userId));
}
