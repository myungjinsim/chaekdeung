import Book, * as books from "../models/book.model";
import { findName } from "../models/profile.model";
import type { BookInsert, BookRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { intField, limitQuery, numericId, objectBody, textField } from "../utils/input";
import { throwDatabaseError } from "../config/supabase";
import * as yes24 from "../yes24";

const NOT_FOUND = "책을 찾을 수 없습니다.";
const ADMIN_ONLY = "책 정보는 관리자만 수정·삭제할 수 있습니다.";

// 공용 책 목록. 제목·저자로 찾을 수 있습니다(비회원도 볼 수 있음).
export async function listBooks(query: Record<string, unknown>) {
  const limit = limitQuery(query.limit, 40, 60);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000)
    throw new HttpError(400, "offset 값이 올바르지 않습니다.");
  const sort = query.sort ?? "recent";
  if (sort !== "recent" && sort !== "title") throw new HttpError(400, "정렬 기준이 올바르지 않습니다.");
  // 필터 문법에 쓰이는 기호를 빼고 글자·숫자·공백만 남깁니다.
  const q =
    query.q === undefined
      ? ""
      : textField(query.q, "q", false, 60).replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
  const { rows, total } = await books.findBookPage({ q, sort, offset, limit });
  const stats = await books.findBookStats(rows.map((row) => Number(row.id)));
  return { items: rows.map((row) => Book.fromDatabase(row, stats.get(Number(row.id)) ?? null)), total };
}

// 인기 TOP: 가장 많은 책장에 꽂힌 책
export async function getPopularBooks(limit: unknown) {
  const ranking = await books.findPopularBookStats(limitQuery(limit, 10, 50));
  if (!ranking.length) return [];
  const rows = await books.findBooksByIds(ranking.map((row) => Number(row.book_id)));
  const byId = new Map(rows.map((row) => [Number(row.id), row]));
  return ranking.flatMap((stats) => {
    const row = byId.get(Number(stats.book_id));
    return row ? [Book.fromDatabase(row, stats)] : [];
  });
}

export async function getBookById(id: string) {
  const bookId = numericId(id);
  // 책과 통계(꽂은 사람 수·감상평 수)는 서로 기다릴 필요가 없어 함께 받습니다.
  const [row, stats] = await Promise.all([books.findBookById(bookId), books.findBookStats([bookId])]);
  if (!row) throw new HttpError(404, NOT_FOUND);
  const book = Book.fromDatabase(row, stats.get(bookId) ?? null);
  // 책등 사진을 제보한 회원이 있으면 닉네임만 붙입니다("책등 사진: OO 님").
  if (row.spine_submitted_by) book.spineCreditName = await findName(row.spine_submitted_by);
  return book;
}

// 예스24 검색(서버가 대신 요청). 이미 공용 목록에 있는 책은 bookId를 붙여 돌려줍니다.
export async function searchYes24(q: unknown) {
  const items = await yes24.searchBooks(q);
  if (!items.length) return [];
  const known = await books.findBookIdsByGoodsNos(items.map((item) => item.goodsNo));
  return items.map((item) => ({ ...item, bookId: known.get(item.goodsNo) ?? null }));
}

// 상품번호로 공용 목록의 책을 찾고, 없으면 예스24에서 가져와 추가합니다.
// 책 내용은 서버가 예스24에서 직접 읽은 값만 쓰므로, 회원이 꾸며 낸 책 정보를 넣을 수 없습니다.
export async function ensureBookByGoodsNo(goodsNo: number): Promise<BookRow> {
  const existing = await books.findBookByGoodsNo(goodsNo);
  if (existing) return existing;
  const book = await yes24.loadBook(goodsNo);
  const { data, error } = await books.insertBook(book);
  if (error) {
    // 두 사람이 같은 책을 동시에 처음 꽂은 경우: 먼저 들어간 행을 씁니다.
    if (error.code === "23505") {
      const raced = await books.findBookByGoodsNo(goodsNo);
      if (raced) return raced;
    }
    throwDatabaseError(error);
  }
  return data!;
}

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
  if (!(await books.bookExists(bookId))) throw new HttpError(404, NOT_FOUND);
  const row = await books.updateBookAs(accessToken, bookId, update);
  if (!row) throw new HttpError(403, ADMIN_ONLY);
  return Book.fromDatabase(row);
}

export async function deleteBook(id: string, accessToken: string) {
  const bookId = numericId(id);
  if (!(await books.bookExists(bookId))) throw new HttpError(404, NOT_FOUND);
  if (!(await books.deleteBookAs(accessToken, bookId))) throw new HttpError(403, ADMIN_ONLY);
}
