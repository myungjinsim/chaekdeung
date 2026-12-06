import { dataOf, throwDatabaseError } from "../config/supabase";
import Book, { bookExists, findBooksByIds } from "../models/book.model";
import { findNames } from "../models/profile.model";
import { findRecommendationCredits } from "../models/recommendation.model";
import { findQuoteBooksOfUser } from "../models/quote.model";
import { findReviewsOfUser, findReviewsOfUserForBooks } from "../models/review.model";
import ShelfItem, * as shelfItems from "../models/shelfItem.model";
import { shelfReview, type RecommendedBy } from "../models/shelfItem.model";
import type { AppUser } from "../types/auth.types";
import type { ReviewRow, ShelfItemRow, ShelfStatus } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numericId, objectBody } from "../utils/input";
import { goodsNoField } from "../yes24";
import { ensureBookByGoodsNo } from "./books.service";
import { resolveShelfOwner } from "./shelves.service";

// 내 책장: 꽂기, 읽기 상태 바꾸기, 순서 바꾸기, 빼기.
const STATUSES: ShelfStatus[] = ["to_read", "reading", "done"];
const NOT_FOUND = "책장에서 이 책을 찾을 수 없습니다.";
const FORBIDDEN = "본인 책장의 책만 바꿀 수 있습니다.";

function statusField(value: unknown, fallback?: ShelfStatus): ShelfStatus {
  if (value === undefined && fallback) return fallback;
  if (typeof value !== "string" || !STATUSES.includes(value as ShelfStatus))
    throw new HttpError(400, "읽기 상태는 to_read, reading, done 가운데 하나여야 합니다.");
  return value as ShelfStatus;
}

// 꽂은 책에 책 정보, 내 감상평, 추천 정보(누가·어떤 메모로)를 붙입니다. 본인 책장 전용입니다.
// 내 감상평을 이미 받아 두었으면(knownReviews) 다시 읽지 않습니다. quoteCounts는 책 번호 → 그 책에서 모은 문장 수입니다.
async function withBooks(
  rows: ShelfItemRow[],
  userId: string,
  accessToken: string,
  knownReviews?: ReviewRow[],
  quoteCounts?: Map<number, number>,
) {
  if (!rows.length) return [];
  const bookIds = rows.map((row) => Number(row.book_id));
  const recommendationIds = rows.flatMap((row) => (row.recommendation_id ? [Number(row.recommendation_id)] : []));
  const [books, reviews, recommendations] = await Promise.all([
    findBooksByIds(bookIds),
    knownReviews ?? findReviewsOfUserForBooks(accessToken, userId, bookIds).then(dataOf),
    recommendationIds.length ? findRecommendationCredits(accessToken, recommendationIds).then(dataOf) : [],
  ]);
  const bookById = new Map(books.map((row) => [Number(row.id), row]));
  const reviewByBook = new Map((reviews ?? []).map((row) => [Number(row.book_id), row]));
  const names = await findNames([
    ...(recommendations ?? []).map((row) => row.recommender_id),
    ...rows.flatMap((row) => (row.found_from ? [row.found_from] : [])),
  ]);
  const recommendedBy = new Map<number, RecommendedBy>(
    (recommendations ?? []).map((row) => [
      Number(row.id),
      { name: names.get(row.recommender_id) ?? "독자", memo: row.memo },
    ]),
  );
  return rows.flatMap((row) => {
    const book = bookById.get(Number(row.book_id));
    if (!book) return [];
    const item = new ShelfItem(
      row,
      Book.fromDatabase(book),
      shelfReview(reviewByBook.get(Number(row.book_id))),
      row.recommendation_id ? (recommendedBy.get(Number(row.recommendation_id)) ?? null) : null,
    );
    item.quoteCount = quoteCounts?.get(Number(row.book_id)) ?? 0;
    // 발견한 책장: 주인이 남아 있으면 지금 닉네임을, 탈퇴했으면 꽂을 때 적어 둔 닉네임을 씁니다.
    const foundName = (row.found_from && names.get(row.found_from)) || row.found_from_name;
    if (foundName) item.foundFrom = { name: foundName };
    return [item];
  });
}

export async function listMyShelf(user: AppUser, accessToken: string, status?: unknown) {
  const filter = status === undefined ? undefined : statusField(status);
  // 꽂은 책, 내 감상평, 내가 모은 문장(어느 책에 몇 개인지)은 서로 기다릴 필요가 없어 함께 받습니다.
  const [rows, reviews, quoteBooks] = await Promise.all([
    shelfItems.findShelfItemsOf(accessToken, user.id, filter),
    findReviewsOfUser(accessToken, user.id).then(dataOf),
    // 문장 수는 숫자 줄에만 쓰는 덧붙임이라, 읽지 못해도(예: 문장 표를 만들기 전의 DB) 책장은 그대로 보여 줍니다.
    Promise.resolve(findQuoteBooksOfUser(accessToken, user.id))
      .then(dataOf)
      .catch(() => null),
  ]);
  const quoteCounts = new Map<number, number>();
  for (const row of quoteBooks ?? []) quoteCounts.set(Number(row.book_id), (quoteCounts.get(Number(row.book_id)) ?? 0) + 1);
  return withBooks(rows, user.id, accessToken, reviews ?? [], quoteCounts);
}

// 책장에 꽂기. { goodsNo }(예스24 상품번호) 또는 { bookId }(이미 공용 목록에 있는 책)를 받습니다.
// 꽂을 때의 읽기 상태를 고를 수 있습니다({ status }, 기본은 읽을 책).
// 남의 책장을 구경하다 꽂을 때는 { bookId, fromOwnerId }로 그 책장 주인을 함께 보내 "어디서 발견했는지"를 남깁니다.
export async function addToShelf(value: unknown, user: AppUser, accessToken: string) {
  const input = objectBody(value);
  const status = statusField(input.status, "to_read");
  let bookId: number;
  if (input.goodsNo !== undefined) {
    bookId = Number((await ensureBookByGoodsNo(goodsNoField(input.goodsNo))).id);
  } else if (input.bookId !== undefined) {
    bookId = numericId(input.bookId);
    if (!(await bookExists(bookId))) throw new HttpError(404, "책을 찾을 수 없습니다.");
  } else {
    throw new HttpError(400, "goodsNo 또는 bookId를 입력하세요.");
  }
  const found = input.fromOwnerId === undefined ? null : await foundFrom(input.fromOwnerId, bookId, user);
  // 꽂는 사람은 요청 본문이 아니라 검증한 계정입니다. 다른 회원 이름으로 꽂으면 RLS가 거절합니다.
  const { data, error } = await shelfItems.insertShelfItemAs(accessToken, {
    user_id: user.id,
    book_id: bookId,
    status,
    ...(found ? { found_from: found.id, found_from_name: found.name } : {}),
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "이미 책장에 꽂혀 있는 책입니다.");
    throwDatabaseError(error);
  }
  return (await withBooks([data!], user.id, accessToken))[0];
}

// "어디서 발견했는지"의 닉네임은 화면이 보낸 값을 쓰지 않고, 책장 주인을 서버가 직접 찾아 정합니다.
// 그 책장에 실제로 꽂혀 있는 책일 때만 기록합니다(내 책장이거나 없는 책이면 기록하지 않음).
async function foundFrom(rawOwnerId: unknown, bookId: number, user: AppUser) {
  const ownerId = await resolveShelfOwner(rawOwnerId);
  if (ownerId === user.id) return null;
  if (!(await shelfItems.isOnShelf(ownerId, bookId))) return null;
  return { id: ownerId, name: (await findNames([ownerId])).get(ownerId) ?? "" };
}

// 읽기 상태 바꾸기. 다 읽은 날은 DB 트리거가 정합니다.
export async function updateShelfItem(id: string, value: unknown, accessToken: string) {
  const itemId = numericId(id);
  const status = statusField(objectBody(value).status);
  if (!(await shelfItems.shelfItemExists(itemId))) throw new HttpError(404, NOT_FOUND);
  const row = await shelfItems.updateShelfItemStatusAs(accessToken, itemId, status);
  if (!row) throw new HttpError(403, FORBIDDEN);
  return (await withBooks([row], row.user_id, accessToken))[0];
}

// 책 순서 바꾸기. { itemIds }에 내 책장의 꽂은 책 번호를 원하는 순서대로 모두 담아 보냅니다.
// 남의 책이 섞여 있으면 403, 그사이 책장이 바뀌어 목록이 맞지 않으면 409입니다(DB 함수가 판단).
const MAX_SHELF_ITEMS = 5000;
export async function reorderShelf(value: unknown, accessToken: string) {
  const { itemIds } = objectBody(value);
  if (!Array.isArray(itemIds) || itemIds.length === 0 || itemIds.length > MAX_SHELF_ITEMS)
    throw new HttpError(400, "itemIds에 책장의 책 번호를 순서대로 담아 보내세요.");
  const ids = itemIds.map((id) => numericId(id));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "같은 책이 두 번 들어 있습니다.");
  await shelfItems.reorderShelfAs(accessToken, ids);
  return { itemIds: ids };
}

// 책장에서 빼기. 그 책에 쓴 감상평도 함께 지워집니다(DB의 외래 키 설정).
export async function removeShelfItem(id: string, accessToken: string) {
  const itemId = numericId(id);
  if (!(await shelfItems.shelfItemExists(itemId))) throw new HttpError(404, NOT_FOUND);
  if (!(await shelfItems.deleteShelfItemAs(accessToken, itemId))) throw new HttpError(403, FORBIDDEN);
}
