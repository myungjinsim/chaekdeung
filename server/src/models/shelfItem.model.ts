import { dataOf, getSupabase, getUserSupabase } from "../config/supabase";
import type { ReviewRow, ShelfItemInsert, ShelfItemRow, ShelfStatus } from "../types/database.types";

// shelf_items 표: 책장에 꽂은 책. 화면에 보내는 모양(ShelfItem)과 DB 질의를 함께 둡니다.
import type Book from "./book.model";

export type ShelfReview = {
  id: number;
  body: string;
  rating: number | null;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
};
// 추천을 받아 꽂은 책이면 누가 추천했는지. 메모는 책장 주인에게만 채워 보냅니다.
export type RecommendedBy = { name: string; memo?: string };

export function shelfReview(
  row: Pick<ReviewRow, "id" | "body" | "rating" | "like_count" | "created_at" | "updated_at"> | null | undefined,
): ShelfReview | null {
  if (!row) return null;
  return {
    id: Number(row.id),
    body: row.body,
    rating: row.rating,
    likeCount: Number(row.like_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// 책장에 꽂힌 책 한 권: 꽂은 기록 + 책 + (있으면) 그 책에 쓴 감상평
export default class ShelfItem {
  id: number;
  status: ShelfStatus;
  addedAt: string;
  finishedAt: string | null;
  book: Book;
  review: ShelfReview | null;
  recommendedBy: RecommendedBy | null;
  // 남의 책장에서 발견해 꽂은 책이면 그 책장 주인의 닉네임(본인 책장을 볼 때만 채웁니다).
  foundFrom: { name: string } | null = null;
  // 책장 주인이 이 책에서 모은 문장의 수
  quoteCount = 0;

  constructor(
    row: Pick<ShelfItemRow, "id" | "status" | "added_at" | "finished_at">,
    book: Book,
    review: ShelfReview | null = null,
    recommendedBy: RecommendedBy | null = null,
  ) {
    this.id = Number(row.id);
    this.status = row.status;
    this.addedAt = row.added_at;
    this.finishedAt = row.finished_at;
    this.book = book;
    this.review = review;
    this.recommendedBy = recommendedBy;
  }
}

// ── DB 질의 ──────────────────────────────────────────────────────────────────
// 내 책장의 꽂은 책들(주인이 정한 순서대로). 요청자의 토큰으로 읽고, "내 책장"이므로 user_id 조건을 함께 겁니다.
export async function findShelfItemsOf(accessToken: string, userId: string, status?: ShelfStatus) {
  let request = getUserSupabase(accessToken).from("shelf_items").select("*").eq("user_id", userId);
  if (status !== undefined) request = request.eq("status", status);
  return dataOf(await request.order("position").order("id")) ?? [];
}
// 책 순서 바꾸기: 내 책장의 책 번호를 원하는 순서대로 모두 넘깁니다. 요청자의 토큰으로 DB 함수를 부르므로
// 함수 안의 수정에도 RLS가 적용되고, 한 번의 실행이 한 트랜잭션입니다. 바뀐 책의 수를 돌려줍니다.
export async function reorderShelfAs(accessToken: string, itemIds: number[]) {
  return dataOf(await getUserSupabase(accessToken).rpc("chaekdeung_reorder_shelf", { p_item_ids: itemIds })) ?? 0;
}
// 꽂기. 꽂는 사람이 요청자와 다르면 RLS가 거절합니다. 이미 꽂힌 책(23505)은 서비스가 안내하도록 결과를 그대로 돌려줍니다.
export function insertShelfItemAs(accessToken: string, item: ShelfItemInsert) {
  return getUserSupabase(accessToken).from("shelf_items").insert(item).select("*").single();
}
export async function shelfItemExists(id: number) {
  return Boolean(dataOf(await getSupabase().from("shelf_items").select("id").eq("id", id).maybeSingle()));
}
// 그 책장에 그 책이 꽂혀 있는지
export async function isOnShelf(ownerId: string, bookId: number) {
  return Boolean(
    dataOf(await getSupabase().from("shelf_items").select("id").eq("user_id", ownerId).eq("book_id", bookId).maybeSingle()),
  );
}
// 수정·삭제는 요청자의 토큰으로 보냅니다. 본인 것이 아니면 RLS가 막아 0행(null/false)이 됩니다.
export async function updateShelfItemStatusAs(accessToken: string, id: number, status: ShelfStatus) {
  return dataOf(
    await getUserSupabase(accessToken).from("shelf_items").update({ status }).eq("id", id).select("*").maybeSingle(),
  );
}
export async function deleteShelfItemAs(accessToken: string, id: number) {
  return Boolean(
    dataOf(await getUserSupabase(accessToken).from("shelf_items").delete().eq("id", id).select("id").maybeSingle()),
  );
}
// 남의 책장 보기: DB 함수가 책·감상평·팔로워 수·받은 추천을 한 번에 돌려줍니다. 없는 책장이면 null.
export async function findShelfView(ownerId: string, viewerId: string | null) {
  return dataOf(await getSupabase().rpc("chaekdeung_shelf_view", { p_owner_id: ownerId, p_viewer_id: viewerId }));
}
// 첫 화면: 무작위 책장 한 개를 고르고 그 책장까지 한 번의 호출로 받습니다. 조건에 맞는 책장이 없으면 null.
// DB에 이 함수가 아직 없으면(schema.sql을 다시 실행하기 전) undefined를 돌려주어, 서비스가 예전 방식
// (고르기 → 책장 보기, 두 번 호출)으로 받게 합니다. 없다는 것은 5분간 기억해 매번 헛걸음하지 않습니다.
const FUNCTION_NOT_FOUND = "PGRST202";
let randomViewMissingUntil = 0;
export async function findRandomShelfView(options: { viewerId: string | null; excludeOwnerId: string | null; minBooks: number }) {
  if (Date.now() < randomViewMissingUntil) return undefined;
  const result = await getSupabase().rpc("chaekdeung_random_shelf_view", {
    p_viewer_id: options.viewerId,
    p_exclude_owner_id: options.excludeOwnerId,
    p_min_books: options.minBooks,
  });
  if (result.error?.code === FUNCTION_NOT_FOUND) {
    randomViewMissingUntil = Date.now() + 5 * 60_000;
    return undefined;
  }
  return dataOf(result);
}
// 무작위 책장 한 개의 주인. 조건에 맞는 책장이 없으면 null. (위 함수가 없는 DB에서만 씁니다.)
export async function findRandomShelfOwner(options: { viewerId: string | null; excludeOwnerId: string | null; minBooks: number }) {
  return dataOf(
    await getSupabase().rpc("chaekdeung_random_shelf", {
      p_exclude_user_id: options.viewerId,
      p_exclude_owner_id: options.excludeOwnerId,
      p_min_books: options.minBooks,
    }),
  );
}
// 책장 찾기: 주인의 닉네임 일부로 책장을 찾습니다(DB 함수 한 번). 정지된 회원·빈 책장은 함수가 빼 줍니다.
export async function findShelvesByOwnerName(options: { query: string; viewerId: string | null; limit: number; preview: number }) {
  return (
    dataOf(
      await getSupabase().rpc("chaekdeung_search_shelves", {
        p_query: options.query,
        p_viewer_id: options.viewerId,
        p_limit: options.limit,
        p_preview: options.preview,
      }),
    ) ?? []
  );
}
