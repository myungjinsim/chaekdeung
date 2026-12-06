import Book from "../models/book.model";
import { findActiveProfileId } from "../models/profile.model";
import ShelfItem, {
  findRandomShelfOwner,
  findRandomShelfView,
  findShelfView,
  findShelvesByOwnerName,
  shelfReview,
} from "../models/shelfItem.model";
import type { AppUser } from "../types/auth.types";
import type { SharedShelfJson } from "../types/database.types";
import HttpError from "../utils/httpError";

// 남의 책장 보기(/shelf/<회원 ID>)와 첫 화면의 무작위 책장. 모든 책장은 공개이고 읽기 전용입니다.
export const SHELF_NOT_FOUND = "책장을 찾을 수 없습니다.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 첫 화면에 무작위로 띄울 책장은 책이 이만큼은 꽂혀 있어야 합니다.
const RANDOM_MIN_BOOKS = 3;

// 책장 주인이 실제로 있는(정지되지 않은) 회원인지 확인합니다.
// 팔로우·추천·발견 기록처럼 "그 책장에 무언가를 하는" 요청에서 씁니다.
export async function resolveShelfOwner(rawOwnerId: unknown): Promise<string> {
  if (typeof rawOwnerId !== "string" || !UUID.test(rawOwnerId)) throw new HttpError(404, SHELF_NOT_FOUND);
  const ownerId = await findActiveProfileId(rawOwnerId);
  if (!ownerId) throw new HttpError(404, SHELF_NOT_FOUND);
  return ownerId;
}

// DB가 돌려준 책장 한 개를 화면에 보내는 모양으로 바꿉니다. 응답에 이메일은 싣지 않습니다.
function toSharedShelf(data: SharedShelfJson, viewer?: AppUser) {
  return {
    ownerId: data.owner_id,
    ownerName: data.owner_name,
    followerCount: Number(data.follower_count),
    // 책장 주인이 모은 문장의 수(책장 머리의 숫자 줄에 씁니다)
    quoteCount: Number(data.quote_count ?? 0),
    viewer: {
      isOwner: viewer?.id === data.owner_id,
      followId: data.viewer_follow_id === null ? null : Number(data.viewer_follow_id),
    },
    items: data.items.map((item) => {
      const shelfItem = new ShelfItem(
        item,
        Book.fromDatabase(item.book),
        shelfReview(item.review),
        item.recommended_by_name ? { name: item.recommended_by_name } : null,
      );
      shelfItem.quoteCount = Number(item.quote_count ?? 0);
      return shelfItem;
    }),
    // 책장이 받은(결정을 기다리는) 추천. 메모는 책장 주인과 쓴 사람이 볼 때만 들어 있습니다.
    recommendations: data.recommendations.map((item) => ({
      id: Number(item.id),
      createdAt: item.created_at,
      book: Book.fromDatabase(item.book),
      recommenderName: item.recommender_name,
      mine: item.mine,
      memo: item.memo,
    })),
  };
}

// 남의 책장 한 개(비회원 포함). 주소는 책장 주인의 회원 ID입니다.
export async function getSharedShelf(rawOwnerId: unknown, viewer?: AppUser) {
  if (typeof rawOwnerId !== "string" || !UUID.test(rawOwnerId)) throw new HttpError(404, SHELF_NOT_FOUND);
  const data = await findShelfView(rawOwnerId, viewer?.id ?? null);
  if (!data) throw new HttpError(404, SHELF_NOT_FOUND);
  return toSharedShelf(data, viewer);
}

// 첫 화면: 책장 가운데 무작위 하나. 본인 책장과 방금 본 책장(exclude)은 뽑지 않습니다.
// 조건에 맞는 책장이 방금 본 것 하나뿐이면 그것을 다시 보여 주고, 하나도 없으면 null입니다.
// 고르기와 책장 보기를 DB 함수 하나로 한 번에 받습니다(DB까지 오가는 횟수를 줄이려고).
export async function getRandomShelf(rawExclude: unknown, viewer?: AppUser) {
  const exclude = typeof rawExclude === "string" && UUID.test(rawExclude) ? rawExclude : null;
  const options = { viewerId: viewer?.id ?? null, minBooks: RANDOM_MIN_BOOKS };
  const picked = await findRandomShelfView({ ...options, excludeOwnerId: exclude });
  if (picked !== undefined) return picked ? toSharedShelf(picked, viewer) : null;
  // 한 번에 받는 함수가 아직 없는 DB: 주인을 고른 뒤 그 책장을 따로 받습니다.
  const pick = (excludeOwnerId: string | null) => findRandomShelfOwner({ ...options, excludeOwnerId });
  const ownerId = (await pick(exclude)) ?? (exclude ? await pick(null) : null);
  return ownerId ? getSharedShelf(ownerId, viewer) : null;
}

// 책장 찾기: 책장 주인의 닉네임 일부로 찾습니다(비회원도 가능). 이메일은 찾는 대상도 응답도 아닙니다.
// 책이 많은 책장부터 최대 20개, 책장마다 앞쪽 책 8권(주인이 정한 순서)만 미리 보기로 담습니다.
const SEARCH_MAX_LENGTH = 20;
const SEARCH_LIMIT = 20;
const SEARCH_PREVIEW = 8;
export async function searchShelves(rawQuery: unknown, viewer?: AppUser) {
  const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
  if (!query) throw new HttpError(400, "찾을 책장 주인의 닉네임을 입력하세요.");
  if ([...query].length > SEARCH_MAX_LENGTH) throw new HttpError(400, `닉네임은 ${SEARCH_MAX_LENGTH}자까지 입력할 수 있습니다.`);
  const rows = await findShelvesByOwnerName({
    query,
    viewerId: viewer?.id ?? null,
    limit: SEARCH_LIMIT,
    preview: SEARCH_PREVIEW,
  });
  return rows.map((row) => ({
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    bookCount: Number(row.book_count),
    doneCount: Number(row.done_count),
    followerCount: Number(row.follower_count),
    viewer: {
      isOwner: viewer?.id === row.owner_id,
      followId: row.viewer_follow_id === null ? null : Number(row.viewer_follow_id),
      overlapCount: Number(row.overlap_count),
    },
    items: row.items.map((item) => ({ id: Number(item.id), status: item.status, book: Book.fromDatabase(item.book) })),
  }));
}
