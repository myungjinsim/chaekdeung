import { throwDatabaseError } from "../config/supabase";
import { findBookCards } from "../models/book.model";
import { findNames } from "../models/profile.model";
import Review, * as reviews from "../models/review.model";
import type { AppUser } from "../types/auth.types";
import type { ReviewRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { intField, limitQuery, numericId, objectBody, textField } from "../utils/input";

// 감상평과 좋아요.
const NOT_FOUND = "감상평을 찾을 수 없습니다.";
const FORBIDDEN = "본인이 쓴 감상평만 수정·삭제할 수 있습니다. (관리자는 모든 감상평 가능)";

// 화면에 글쓴이 이름을 보여 주기 위해 닉네임만 붙입니다(이메일 등은 내보내지 않음).
async function withAuthors(rows: ReviewRow[]) {
  const names = await findNames(rows.map((row) => row.user_id));
  return rows.map((row) => Review.fromDatabase(row, names.get(row.user_id)));
}
// 글쓴이 이름과, 어떤 책에 대한 글인지를 함께 붙입니다.
// 둘은 서로 기다릴 필요가 없어 동시에 받습니다(DB까지 한 번 덜 오갑니다).
async function withAuthorsAndBooks(rows: ReviewRow[]) {
  if (!rows.length) return [];
  const [list, books] = await Promise.all([
    withAuthors(rows),
    findBookCards([...new Set(rows.map((row) => Number(row.book_id)))]),
  ]);
  const byId = new Map(books.map((book) => [Number(book.id), book]));
  for (const review of list) {
    const book = byId.get(review.bookId);
    if (book)
      review.book = {
        id: Number(book.id),
        title: book.title,
        author: book.author,
        color: book.color,
        coverUrl: book.cover_url,
      };
  }
  return list;
}

// 책 한 권에 모인 감상평(비회원도 읽을 수 있음). 좋아요 많은 순, 같으면 최신 순.
// bookId 없이 부르면 최근 감상평을 책 정보와 함께 돌려줍니다(관리 화면에서 사용).
export async function listReviews(bookId: unknown) {
  if (bookId === undefined) return withAuthorsAndBooks(await reviews.findRecentReviews(100));
  if (typeof bookId !== "string") throw new HttpError(400, "bookId가 올바르지 않습니다.");
  return withAuthors(await reviews.findReviewsOfBook(numericId(bookId), 200));
}

// 인기 TOP: 좋아요가 많은 감상평. 어떤 책에 대한 글인지 함께 돌려줍니다.
export async function getPopularReviews(limit: unknown) {
  return withAuthorsAndBooks(await reviews.findPopularReviews(limitQuery(limit, 10, 50)));
}

// 내가 좋아요를 누른 감상평 번호들(RLS: 본인 것만 읽힘)
export function listLikedReviewIds(user: AppUser, accessToken: string) {
  return reviews.findLikedReviewIds(accessToken, user.id);
}

function reviewInput(value: unknown, partial = false) {
  const input = objectBody(value);
  const row: { body?: string; rating?: number | null } = {};
  if (!partial || input.body !== undefined) row.body = textField(input.body, "body", true, 3000);
  if (input.rating !== undefined) row.rating = intField(input.rating, "rating", 1, 5);
  if (partial && !Object.keys(row).length) throw new HttpError(400, "수정할 값을 입력하세요.");
  return row;
}

// 감상평 쓰기. 글쓴이는 요청 본문이 아니라 검증한 계정입니다.
// 내 책장에 꽂은 책이 아니면 DB의 외래 키가 거절합니다(23503).
export async function createReview(value: unknown, user: AppUser, accessToken: string) {
  const input = objectBody(value);
  const bookId = numericId(input.bookId);
  const fields = reviewInput(value);
  const { data, error } = await reviews.insertReviewAs(accessToken, {
    user_id: user.id,
    book_id: bookId,
    body: fields.body!,
    rating: fields.rating ?? null,
  });
  if (error) {
    if (error.code === "23503") throw new HttpError(400, "내 책장에 꽂은 책에만 감상평을 쓸 수 있습니다.");
    if (error.code === "23505") throw new HttpError(409, "이 책에는 이미 감상평을 썼습니다. 쓴 글을 수정해 주세요.");
    throwDatabaseError(error);
  }
  return Review.fromDatabase(data!, user.name);
}

async function findReview(id: number) {
  const row = await reviews.findReviewById(id);
  if (!row) throw new HttpError(404, NOT_FOUND);
  return row;
}

// 수정·삭제는 요청자의 토큰으로 보냅니다. 본인 글인지, 관리자인지는 RLS 정책이 판단하고
// 정책이 막으면 0행이 되어 서버가 403으로 응답합니다.
export async function updateReview(id: string, value: unknown, accessToken: string) {
  const reviewId = numericId(id);
  const fields = reviewInput(value, true);
  await findReview(reviewId);
  const row = await reviews.updateReviewAs(accessToken, reviewId, fields);
  if (!row) throw new HttpError(403, FORBIDDEN);
  return (await withAuthors([row]))[0];
}

export async function deleteReview(id: string, accessToken: string) {
  const reviewId = numericId(id);
  await findReview(reviewId);
  if (!(await reviews.deleteReviewAs(accessToken, reviewId))) throw new HttpError(403, FORBIDDEN);
}

// 좋아요. 한 사람이 한 감상평에 한 번만(DB 기본 키), 자기 글에는 불가(RLS 정책).
// 좋아요 수는 DB 트리거가 맞추므로 여기서는 결과만 다시 읽습니다.
export async function likeReview(id: string, user: AppUser, accessToken: string) {
  const reviewId = numericId(id);
  const review = await findReview(reviewId);
  if (review.user_id === user.id) throw new HttpError(403, "자기 감상평에는 좋아요를 누를 수 없습니다.");
  const { error } = await reviews.insertLikeAs(accessToken, reviewId, user.id);
  // 이미 누른 경우(23505)는 그대로 성공으로 봅니다.
  if (error && error.code !== "23505") {
    if (error.code === "42501") throw new HttpError(403, "자기 감상평에는 좋아요를 누를 수 없습니다.");
    throwDatabaseError(error);
  }
  return { liked: true, likeCount: Number((await findReview(reviewId)).like_count) };
}

export async function unlikeReview(id: string, user: AppUser, accessToken: string) {
  const reviewId = numericId(id);
  await findReview(reviewId);
  await reviews.deleteLikeAs(accessToken, reviewId, user.id);
  return { liked: false, likeCount: Number((await findReview(reviewId)).like_count) };
}
