import { dataOf, getSupabase, getUserSupabase } from "../config/supabase";
import type { BookInsert, BookRow, BookStatsRow } from "../types/database.types";

// books 표: 모든 회원이 함께 쓰는 책 목록. 화면에 보내는 모양(Book)과 DB 질의를 함께 둡니다.

export type BookStats = { shelfCount: number; doneCount: number; reviewCount: number };

// DB의 책 행(snake_case)을 화면에 보내는 모양(camelCase)으로 바꿉니다.
export default class Book {
  id: number;
  goodsNo: number;
  title: string;
  author: string;
  publisher: string;
  publishedOn: string;
  pageCount: number | null;
  widthMm: number | null;
  heightMm: number | null;
  thicknessMm: number | null;
  coverUrl: string;
  spineUrl: string;
  hasSpine: boolean;
  spineWidthPx: number | null;
  spineHeightPx: number | null;
  color: string;
  // 책등 사진을 제보해 승인받은 회원의 닉네임(예스24 사진이면 null). 서비스가 채웁니다.
  spineCreditName: string | null = null;
  createdAt: string;
  shelfCount?: number;
  doneCount?: number;
  reviewCount?: number;

  constructor(row: BookRow) {
    this.id = Number(row.id);
    this.goodsNo = Number(row.yes24_goods_no);
    this.title = row.title;
    this.author = row.author;
    this.publisher = row.publisher;
    this.publishedOn = row.published_on;
    this.pageCount = row.page_count;
    this.widthMm = row.width_mm;
    this.heightMm = row.height_mm;
    this.thicknessMm = row.thickness_mm;
    this.coverUrl = row.cover_url;
    this.spineUrl = row.spine_url;
    this.hasSpine = row.has_spine;
    this.spineWidthPx = row.spine_width_px;
    this.spineHeightPx = row.spine_height_px;
    this.color = row.color;
    this.createdAt = row.created_at;
  }

  static fromDatabase(row: BookRow, stats?: BookStatsRow | null): Book {
    const book = new Book(row);
    return stats === undefined ? book : book.withStats(stats);
  }

  withStats(stats: BookStatsRow | null): this {
    this.shelfCount = Number(stats?.shelf_count ?? 0);
    this.doneCount = Number(stats?.done_count ?? 0);
    this.reviewCount = Number(stats?.review_count ?? 0);
    return this;
  }
}

// ── DB 질의 ──────────────────────────────────────────────────────────────────
// 책마다 꽂은 사람 수·다 읽은 사람 수·감상평 수
export async function findBookStats(ids: number[]): Promise<Map<number, BookStatsRow>> {
  const stats = new Map<number, BookStatsRow>();
  if (!ids.length) return stats;
  const rows = dataOf(await getSupabase().rpc("chaekdeung_book_stats", { p_book_ids: ids }));
  for (const row of rows ?? []) stats.set(Number(row.book_id), row);
  return stats;
}
// 목록 한 쪽. q는 글자·숫자·공백만 남긴 검색어입니다.
export async function findBookPage(options: { q: string; sort: "recent" | "title"; offset: number; limit: number }) {
  let request = getSupabase().from("books").select("*", { count: "exact" });
  if (options.q) request = request.or(`title.ilike.*${options.q}*,author.ilike.*${options.q}*`);
  request =
    options.sort === "title"
      ? request.order("title").order("id")
      : request.order("created_at", { ascending: false }).order("id", { ascending: false });
  const result = await request.range(options.offset, options.offset + options.limit - 1);
  const rows = dataOf(result) ?? [];
  return { rows, total: result.count ?? rows.length };
}
// 가장 많은 책장에 꽂힌 책의 번호와 수(많은 순)
export async function findPopularBookStats(limit: number) {
  return dataOf(await getSupabase().rpc("chaekdeung_popular_books", { p_limit: limit })) ?? [];
}
export async function findBooksByIds(ids: number[]) {
  return dataOf(await getSupabase().from("books").select("*").in("id", ids)) ?? [];
}
export async function findBookById(id: number) {
  return dataOf(await getSupabase().from("books").select("*").eq("id", id).maybeSingle());
}
export async function bookExists(id: number) {
  return Boolean(dataOf(await getSupabase().from("books").select("id").eq("id", id).maybeSingle()));
}
export async function findBookByGoodsNo(goodsNo: number) {
  return dataOf(await getSupabase().from("books").select("*").eq("yes24_goods_no", goodsNo).maybeSingle());
}
// 예스24 상품번호 → 이미 목록에 있는 책 번호
export async function findBookIdsByGoodsNos(goodsNos: number[]) {
  const rows = dataOf(await getSupabase().from("books").select("id,yes24_goods_no").in("yes24_goods_no", goodsNos));
  return new Map((rows ?? []).map((row) => [Number(row.yes24_goods_no), Number(row.id)]));
}
// 감상평·제보 목록에 붙일 책의 짧은 정보
export async function findBookCards(ids: number[]) {
  return dataOf(await getSupabase().from("books").select("id,title,author,color,cover_url").in("id", ids)) ?? [];
}
export async function findBookLabels(ids: number[]) {
  return dataOf(await getSupabase().from("books").select("id,title,author,color").in("id", ids)) ?? [];
}
export async function findBookSpineState(id: number) {
  return dataOf(await getSupabase().from("books").select("id,has_spine").eq("id", id).maybeSingle());
}
// 새 책 넣기. 같은 상품번호가 이미 있으면(23505) 서비스가 처리하도록 결과를 그대로 돌려줍니다.
export function insertBook(book: BookInsert) {
  return getSupabase().from("books").insert(book).select("*").single();
}
// 수정·삭제는 요청자의 토큰으로 보냅니다. 관리자가 아니면 RLS가 막아 0행(null/false)이 됩니다.
export async function updateBookAs(accessToken: string, id: number, update: Partial<BookInsert>) {
  return dataOf(await getUserSupabase(accessToken).from("books").update(update).eq("id", id).select("*").maybeSingle());
}
export async function deleteBookAs(accessToken: string, id: number) {
  return Boolean(dataOf(await getUserSupabase(accessToken).from("books").delete().eq("id", id).select("id").maybeSingle()));
}
