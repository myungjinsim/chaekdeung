import { getSupabase, getUserSupabase, throwDatabaseError } from "../config/supabase";
import Book from "../models/book.model";
import type { BookInsert, BookRow, BookStatsRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { intField, limitQuery, numericId, objectBody, textField } from "../utils/input";
import * as yes24 from "./yes24.service";

const NOT_FOUND = "책을 찾을 수 없습니다.";

async function statsFor(ids: number[]): Promise<Map<number, BookStatsRow>> {
  const stats = new Map<number, BookStatsRow>();
  if (!ids.length) return stats;
  const { data, error } = await getSupabase().rpc("chaekdeung_book_stats", { p_book_ids: ids });
  if (error) throwDatabaseError(error);
  for (const row of data ?? []) stats.set(Number(row.book_id), row);
  return stats;
}

// 공용 책 목록. 제목·저자로 거를 수 있습니다(비회원도 볼 수 있음).
export async function listBooks(query: Record<string, unknown>) {
  const limit = limitQuery(query.limit, 40, 60);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000)
    throw new HttpError(400, "offset 값이 올바르지 않습니다.");
  const sort = query.sort ?? "recent";
  if (sort !== "recent" && sort !== "title") throw new HttpError(400, "정렬 기준이 올바르지 않습니다.");
  let request = getSupabase().from("books").select("*", { count: "exact" });
  if (query.q !== undefined) {
    // 필터 문법에 쓰이는 기호를 빼고 글자·숫자·공백만 남깁니다.
    const q = textField(query.q, "q", false, 60).replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
    if (q) request = request.or(`title.ilike.*${q}*,author.ilike.*${q}*`);
  }
  request =
    sort === "title"
      ? request.order("title").order("id")
      : request.order("created_at", { ascending: false }).order("id", { ascending: false });
  const { data, error, count } = await request.range(offset, offset + limit - 1);
  if (error) throwDatabaseError(error);
  const rows = data ?? [];
  const stats = await statsFor(rows.map((row) => Number(row.id)));
  return {
    items: rows.map((row) => Book.fromDatabase(row, stats.get(Number(row.id)) ?? null)),
    total: count ?? rows.length,
  };
}

// 인기 TOP: 가장 많은 책장에 꽂힌 책
export async function getPopularBooks(limit: unknown) {
  const { data, error } = await getSupabase().rpc("chaekdeung_popular_books", {
    p_limit: limitQuery(limit, 10, 50),
  });
  if (error) throwDatabaseError(error);
  const ranking = data ?? [];
  if (!ranking.length) return [];
  const books = await getSupabase()
    .from("books")
    .select("*")
    .in("id", ranking.map((row) => Number(row.book_id)));
  if (books.error) throwDatabaseError(books.error);
  const byId = new Map((books.data ?? []).map((row) => [Number(row.id), row]));
  return ranking.flatMap((stats) => {
    const row = byId.get(Number(stats.book_id));
    return row ? [Book.fromDatabase(row, stats)] : [];
  });
}

export async function getBookById(id: string) {
  const bookId = numericId(id);
  const { data, error } = await getSupabase().from("books").select("*").eq("id", bookId).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, NOT_FOUND);
  const book = Book.fromDatabase(data, (await statsFor([bookId])).get(bookId) ?? null);
  // 책등 사진을 제보한 회원이 있으면 닉네임만 붙입니다("책등 사진: OO 님").
  if (data.spine_submitted_by) {
    const profile = await getSupabase().from("profiles").select("name").eq("id", data.spine_submitted_by).maybeSingle();
    if (profile.error) throwDatabaseError(profile.error);
    book.spineCreditName = profile.data?.name ?? null;
  }
  return book;
}

// 예스24 검색(서버가 대신 요청). 이미 공용 목록에 있는 책은 bookId를 붙여 돌려줍니다.
export async function searchYes24(q: unknown) {
  const items = await yes24.searchBooks(q);
  if (!items.length) return [];
  const { data, error } = await getSupabase()
    .from("books")
    .select("id,yes24_goods_no")
    .in("yes24_goods_no", items.map((item) => item.goodsNo));
  if (error) throwDatabaseError(error);
  const known = new Map((data ?? []).map((row) => [Number(row.yes24_goods_no), Number(row.id)]));
  return items.map((item) => ({ ...item, bookId: known.get(item.goodsNo) ?? null }));
}

// 상품번호로 공용 목록의 책을 찾고, 없으면 예스24에서 가져와 추가합니다.
// 책 내용은 서버가 예스24에서 직접 읽은 값만 쓰므로, 회원이 꾸며 낸 책 정보를 넣을 수 없습니다.
export async function ensureBookByGoodsNo(goodsNo: number, userId: string): Promise<BookRow> {
  const db = getSupabase();
  const find = async () => {
    const { data, error } = await db.from("books").select("*").eq("yes24_goods_no", goodsNo).maybeSingle();
    if (error) throwDatabaseError(error);
    return data;
  };
  const existing = await find();
  if (existing) return existing;
  const book = await yes24.loadBook(goodsNo);
  const { data, error } = await db
    .from("books")
    .insert({ ...book, created_by: userId })
    .select("*")
    .single();
  if (error) {
    // 두 사람이 같은 책을 동시에 처음 꽂은 경우: 먼저 들어간 행을 씁니다.
    if (error.code === "23505") {
      const raced = await find();
      if (raced) return raced;
    }
    throwDatabaseError(error);
  }
  return data!;
}

async function assertExists(id: number) {
  const { data, error } = await getSupabase().from("books").select("id").eq("id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, NOT_FOUND);
}
const ADMIN_ONLY = "책 정보는 관리자만 수정·삭제할 수 있습니다.";

// 아래 두 함수는 요청자의 토큰으로 실행합니다. 관리자인지는 RLS 정책이 판단하고,
// 정책이 막은 수정·삭제는 0행이 되므로 서버는 그것을 403으로 응답합니다.
export async function updateBook(id: string, value: unknown, accessToken: string) {
  const bookId = numericId(id);
  const input = objectBody(value);
  const update: Partial<BookInsert> = {};
  if (input.title !== undefined) update.title = textField(input.title, "title", true, 300);
  if (input.author !== undefined) update.author = textField(input.author, "author", false, 300);
  if (input.publisher !== undefined) update.publisher = textField(input.publisher, "publisher", false, 200);
  if (input.pageCount !== undefined) update.page_count = intField(input.pageCount, "pageCount", 1, 20000);
  if (input.color !== undefined) {
    if (typeof input.color !== "string" || !/^#[0-9a-f]{6}$/.test(input.color))
      throw new HttpError(400, "색은 #rrggbb 형식(소문자)이어야 합니다.");
    update.color = input.color;
  }
  if (!Object.keys(update).length) throw new HttpError(400, "수정할 값을 입력하세요.");
  await assertExists(bookId);
  const { data, error } = await getUserSupabase(accessToken)
    .from("books")
    .update(update)
    .eq("id", bookId)
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, ADMIN_ONLY);
  return Book.fromDatabase(data);
}

export async function deleteBook(id: string, accessToken: string) {
  const bookId = numericId(id);
  await assertExists(bookId);
  const { data, error } = await getUserSupabase(accessToken)
    .from("books")
    .delete()
    .eq("id", bookId)
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, ADMIN_ONLY);
}
