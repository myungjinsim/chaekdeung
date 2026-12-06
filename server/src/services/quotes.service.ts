import { throwDatabaseError } from "../config/supabase";
import { findBookCards } from "../models/book.model";
import { findActiveName, findNames } from "../models/profile.model";
import Quote, * as quotes from "../models/quote.model";
import type { AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { intField, numericId, objectBody, textField } from "../utils/input";
import { SHELF_NOT_FOUND } from "./shelves.service";

// 문장 모으기: 책에서 옮겨 적은 문장과 좋아요. 감상평과 같은 규칙을 따르되, 한 책에 여러 개를 남길 수 있고 고치지는 못합니다.
const NOT_FOUND = "문장을 찾을 수 없습니다.";
const FORBIDDEN = "본인이 남긴 문장만 지울 수 있습니다. (관리자는 모든 문장 가능)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const QUOTE_MAX_LENGTH = 500;
const BOOK_LIMIT = 200;
const USER_LIMIT = 500;

// 책 한 권에서 모인 문장(비회원도 읽을 수 있음). 좋아요 많은 순, 같으면 최신 순. 남긴 사람은 닉네임만 붙입니다.
export async function listQuotesOfBook(rawBookId: unknown) {
  if (typeof rawBookId !== "string") throw new HttpError(400, "bookId가 올바르지 않습니다.");
  const rows = await quotes.findQuotesOfBook(numericId(rawBookId), BOOK_LIMIT);
  const names = await findNames(rows.map((row) => row.user_id));
  return rows.map((row) => new Quote(row, names.get(row.user_id)));
}

// 회원 한 명이 모은 문장(비회원도 읽을 수 있음). 최신 순이고, 어느 책의 문장인지 함께 돌려줍니다.
// 없는 회원·정지된 회원이면 없는 책장과 같은 404입니다.
export async function listQuotesOfUser(rawUserId: unknown) {
  if (typeof rawUserId !== "string" || !UUID.test(rawUserId)) throw new HttpError(404, SHELF_NOT_FOUND);
  // 회원 확인과 문장 읽기는 서로 기다릴 필요가 없어 함께 보냅니다.
  const [ownerName, rows] = await Promise.all([findActiveName(rawUserId), quotes.findQuotesOfUser(rawUserId, USER_LIMIT)]);
  if (ownerName === null) throw new HttpError(404, SHELF_NOT_FOUND);
  const books = rows.length ? await findBookCards([...new Set(rows.map((row) => Number(row.book_id)))]) : [];
  const byId = new Map(books.map((book) => [Number(book.id), book]));
  return {
    owner: { id: rawUserId, name: ownerName },
    quotes: rows.map((row) => {
      const quote = new Quote(row, ownerName);
      const book = byId.get(quote.bookId);
      if (book) quote.book = { id: Number(book.id), title: book.title, author: book.author, color: book.color, coverUrl: book.cover_url };
      return quote;
    }),
  };
}

// 내가 좋아요를 누른 문장 번호들(RLS: 본인 것만 읽힘)
export function listLikedQuoteIds(user: AppUser, accessToken: string) {
  return quotes.findLikedQuoteIds(accessToken, user.id);
}

// 문장 남기기. 남기는 사람은 요청 본문이 아니라 검증한 계정입니다.
// 내 책장에 꽂은 책이 아니면 DB의 외래 키가 거절합니다(23503).
export async function createQuote(value: unknown, user: AppUser, accessToken: string) {
  const input = objectBody(value);
  const bookId = numericId(input.bookId);
  const body = textField(input.body, "body", true, QUOTE_MAX_LENGTH);
  const page = intField(input.page, "page", 1, 9999);
  const { data, error } = await quotes.insertQuoteAs(accessToken, { user_id: user.id, book_id: bookId, body, page });
  if (error) {
    if (error.code === "23503") throw new HttpError(400, "내 책장에 꽂은 책에만 문장을 남길 수 있습니다.");
    throwDatabaseError(error);
  }
  return new Quote(data!, user.name);
}

async function findQuote(id: number) {
  const row = await quotes.findQuoteById(id);
  if (!row) throw new HttpError(404, NOT_FOUND);
  return row;
}

// 지우기는 요청자의 토큰으로 보냅니다. 본인 문장인지, 관리자인지는 RLS 정책이 판단하고
// 정책이 막으면 0행이 되어 서버가 403으로 응답합니다.
export async function deleteQuote(id: string, accessToken: string) {
  const quoteId = numericId(id);
  await findQuote(quoteId);
  if (!(await quotes.deleteQuoteAs(accessToken, quoteId))) throw new HttpError(403, FORBIDDEN);
}

// 좋아요. 한 사람이 한 문장에 한 번만(DB 기본 키), 자기 문장에는 불가(RLS 정책).
// 좋아요 수는 DB 트리거가 맞추므로 여기서는 결과만 다시 읽습니다.
export async function likeQuote(id: string, user: AppUser, accessToken: string) {
  const quoteId = numericId(id);
  const quote = await findQuote(quoteId);
  if (quote.user_id === user.id) throw new HttpError(403, "자기 문장에는 좋아요를 누를 수 없습니다.");
  const { error } = await quotes.insertQuoteLikeAs(accessToken, quoteId, user.id);
  // 이미 누른 경우(23505)는 그대로 성공으로 봅니다.
  if (error && error.code !== "23505") {
    if (error.code === "42501") throw new HttpError(403, "자기 문장에는 좋아요를 누를 수 없습니다.");
    throwDatabaseError(error);
  }
  return { liked: true, likeCount: Number((await findQuote(quoteId)).like_count) };
}

export async function unlikeQuote(id: string, user: AppUser, accessToken: string) {
  const quoteId = numericId(id);
  await findQuote(quoteId);
  await quotes.deleteQuoteLikeAs(accessToken, quoteId, user.id);
  return { liked: false, likeCount: Number((await findQuote(quoteId)).like_count) };
}
