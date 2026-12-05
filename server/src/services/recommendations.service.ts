import Book, { findBooksByIds } from "../models/book.model";
import { findNames } from "../models/profile.model";
import * as recommendations from "../models/recommendation.model";
import type { AppUser } from "../types/auth.types";
import type { RecommendationRow } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numericId, objectBody, textField } from "../utils/input";
import { goodsNoField } from "../yes24";
import { ensureBookByGoodsNo } from "./books.service";
import { resolveShelfOwner } from "./shelves.service";

// 추천: 남의 책장에 책과 메모를 놓고 가고, 책장 주인이 꽂을지 돌려보낼지 정합니다.
const NOT_FOUND = "추천을 찾을 수 없습니다.";

// 추천 행에 책과 닉네임을 붙여 화면용 모양으로 바꿉니다. 이 함수는 메모를 읽어도 되는 사람
// (책장 주인, 쓴 사람, 관리자)에게 보내는 응답에만 씁니다.
async function present(rows: RecommendationRow[]) {
  if (!rows.length) return [];
  const [books, names] = await Promise.all([
    findBooksByIds([...new Set(rows.map((row) => Number(row.book_id)))]),
    findNames(rows.flatMap((row) => [row.owner_id, row.recommender_id])),
  ]);
  const bookById = new Map(books.map((row) => [Number(row.id), row]));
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
  const rows = await recommendations.createRecommendation({
    ownerId,
    recommenderId: user.id,
    bookId: Number(book.id),
    memo,
  });
  return (await present(rows))[0];
}

// 내 책장에 놓여 있는(결정을 기다리는) 추천. 요청자의 토큰으로 읽습니다(RLS: 책장 주인·쓴 사람만).
export async function listReceived(user: AppUser, accessToken: string) {
  return present(await recommendations.findPendingForOwner(accessToken, user.id));
}

// 내가 추천한 책과 그 상태(기다리는 중/꽂힘/돌려보냄)
export async function listSent(user: AppUser, accessToken: string) {
  return present(await recommendations.findSentBy(accessToken, user.id));
}

// 책장 주인의 결정: 꽂기(shelve) 또는 돌려보내기(return).
// DB 함수 한 번(=한 트랜잭션)으로 처리하고, 주인이 맞는지는 함수가 검증한 계정 ID로 확인합니다.
export async function decideRecommendation(id: string, action: "shelve" | "return", user: AppUser) {
  return (await present(await recommendations.decideRecommendation(numericId(id), user.id, action)))[0];
}

// 거두기·삭제: 쓴 사람은 대기 중인 추천만, 관리자는 모두(RLS 정책이 판단, 막히면 0행 → 403).
export async function deleteRecommendation(id: string, accessToken: string) {
  const recommendationId = numericId(id);
  if (!(await recommendations.recommendationExists(recommendationId))) throw new HttpError(404, NOT_FOUND);
  if (!(await recommendations.deleteRecommendationAs(accessToken, recommendationId)))
    throw new HttpError(403, "결정을 기다리는 내 추천만 거둘 수 있습니다.");
}

// 관리자용: 최근 추천 전체(메모 포함)
export async function listAllRecommendations() {
  return present(await recommendations.findRecentRecommendations());
}

// 관리자용: 부적절한 메모 고치기. 요청자의 토큰으로 보내므로 관리자가 아니면 RLS가 0행으로 막습니다.
export async function updateMemo(id: string, body: unknown, accessToken: string) {
  const recommendationId = numericId(id);
  const memo = textField(objectBody(body).memo, "memo", true, 200);
  if (!(await recommendations.recommendationExists(recommendationId))) throw new HttpError(404, NOT_FOUND);
  const row = await recommendations.updateMemoAs(accessToken, recommendationId, memo);
  if (!row) throw new HttpError(403, "추천 메모는 관리자만 고칠 수 있습니다.");
  return (await present([row]))[0];
}
