import { getSupabase, getUserSupabase, throwDatabaseError } from "../config/supabase";
import Book from "../models/book.model";
import ShelfItem, { shelfReview, type RecommendedBy } from "../models/shelfItem.model";
import type { AppUser } from "../types/auth.types";
import type { ShelfItemRow, ShelfStatus } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numericId, objectBody } from "../utils/input";
import { ensureBookByGoodsNo } from "./books.service";
import { goodsNoField } from "./yes24.service";

const STATUSES: ShelfStatus[] = ["to_read", "reading", "done"];
const NOT_FOUND = "책장에서 이 책을 찾을 수 없습니다.";
const FORBIDDEN = "본인 책장의 책만 바꿀 수 있습니다.";
export const SHELF_NOT_FOUND = "책장을 찾을 수 없습니다.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 첫 화면에 무작위로 띄울 책장은 책이 이만큼은 꽂혀 있어야 합니다.
const RANDOM_MIN_BOOKS = 3;

function statusField(value: unknown, fallback?: ShelfStatus): ShelfStatus {
  if (value === undefined && fallback) return fallback;
  if (typeof value !== "string" || !STATUSES.includes(value as ShelfStatus))
    throw new HttpError(400, "읽기 상태는 to_read, reading, done 가운데 하나여야 합니다.");
  return value as ShelfStatus;
}

// 책장 행에 책, 내 감상평, 추천 정보(누가·어떤 메모로)를 붙입니다. 본인 책장 전용입니다.
async function withBooks(rows: ShelfItemRow[], userId: string, accessToken: string) {
  if (!rows.length) return [];
  const userDb = getUserSupabase(accessToken);
  const bookIds = rows.map((row) => Number(row.book_id));
  const recommendationIds = rows.flatMap((row) => (row.recommendation_id ? [Number(row.recommendation_id)] : []));
  const [books, reviews, recommendations] = await Promise.all([
    getSupabase().from("books").select("*").in("id", bookIds),
    userDb.from("reviews").select("*").eq("user_id", userId).in("book_id", bookIds),
    recommendationIds.length
      ? userDb.from("recommendations").select("id,recommender_id,memo").in("id", recommendationIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (books.error) throwDatabaseError(books.error);
  if (reviews.error) throwDatabaseError(reviews.error);
  if (recommendations.error) throwDatabaseError(recommendations.error);
  const bookById = new Map((books.data ?? []).map((row) => [Number(row.id), row]));
  const reviewByBook = new Map((reviews.data ?? []).map((row) => [Number(row.book_id), row]));
  const names = await namesOf([
    ...(recommendations.data ?? []).map((row) => row.recommender_id),
    ...rows.flatMap((row) => (row.found_from ? [row.found_from] : [])),
  ]);
  const recommendedBy = new Map<number, RecommendedBy>(
    (recommendations.data ?? []).map((row) => [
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
    // 발견한 책장: 주인이 남아 있으면 지금 닉네임을, 탈퇴했으면 꽂을 때 적어 둔 닉네임을 씁니다.
    const foundName = (row.found_from && names.get(row.found_from)) || row.found_from_name;
    if (foundName) item.foundFrom = { name: foundName };
    return [item];
  });
}

// 닉네임만 읽습니다(이메일 등 다른 계정 정보는 가져오지 않음).
export async function namesOf(userIds: string[]) {
  const names = new Map<string, string>();
  const ids = [...new Set(userIds)];
  if (!ids.length) return names;
  const { data, error } = await getSupabase().from("profiles").select("id,name").in("id", ids);
  if (error) throwDatabaseError(error);
  for (const profile of data ?? []) names.set(profile.id, profile.name);
  return names;
}

// 내 책장. 요청자의 토큰으로 읽고, "내 책장"이므로 user_id 조건을 함께 겁니다.
export async function listMyShelf(user: AppUser, accessToken: string, status?: unknown) {
  let request = getUserSupabase(accessToken).from("shelf_items").select("*").eq("user_id", user.id);
  if (status !== undefined) request = request.eq("status", statusField(status));
  const { data, error } = await request.order("added_at").order("id");
  if (error) throwDatabaseError(error);
  return withBooks(data ?? [], user.id, accessToken);
}

// 책장에 꽂기. { goodsNo }(예스24 상품번호) 또는 { bookId }(이미 공용 목록에 있는 책)를 받습니다.
// 남의 책장을 구경하다 꽂을 때는 { bookId, fromOwnerId }로 그 책장 주인을 함께 보내 "어디서 발견했는지"를 남깁니다.
export async function addToShelf(value: unknown, user: AppUser, accessToken: string) {
  const input = objectBody(value);
  const status = statusField(input.status, "to_read");
  let bookId: number;
  if (input.goodsNo !== undefined) {
    bookId = Number((await ensureBookByGoodsNo(goodsNoField(input.goodsNo), user.id)).id);
  } else if (input.bookId !== undefined) {
    bookId = numericId(input.bookId);
    const { data, error } = await getSupabase().from("books").select("id").eq("id", bookId).maybeSingle();
    if (error) throwDatabaseError(error);
    if (!data) throw new HttpError(404, "책을 찾을 수 없습니다.");
  } else {
    throw new HttpError(400, "goodsNo 또는 bookId를 입력하세요.");
  }
  const found = input.fromOwnerId === undefined ? null : await foundFrom(input.fromOwnerId, bookId, user);
  // 꽂는 사람은 요청 본문이 아니라 검증한 계정입니다. 다른 회원 이름으로 꽂으면 RLS가 거절합니다.
  const { data, error } = await getUserSupabase(accessToken)
    .from("shelf_items")
    .insert({
      user_id: user.id,
      book_id: bookId,
      status,
      ...(found ? { found_from: found.id, found_from_name: found.name } : {}),
    })
    .select("*")
    .single();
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
  const { data, error } = await getSupabase()
    .from("shelf_items")
    .select("id")
    .eq("user_id", ownerId)
    .eq("book_id", bookId)
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) return null;
  return { id: ownerId, name: (await namesOf([ownerId])).get(ownerId) ?? "" };
}

async function assertExists(id: number) {
  const { data, error } = await getSupabase().from("shelf_items").select("id").eq("id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, NOT_FOUND);
}

// 읽기 상태 바꾸기. 다 읽은 날은 DB 트리거가 정합니다.
export async function updateShelfItem(id: string, value: unknown, accessToken: string) {
  const itemId = numericId(id);
  const status = statusField(objectBody(value).status);
  await assertExists(itemId);
  const { data, error } = await getUserSupabase(accessToken)
    .from("shelf_items")
    .update({ status })
    .eq("id", itemId)
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, FORBIDDEN);
  return (await withBooks([data], data.user_id, accessToken))[0];
}

// 책장에서 빼기. 그 책에 쓴 감상평도 함께 지워집니다(DB의 외래 키 설정).
export async function removeShelfItem(id: string, accessToken: string) {
  const itemId = numericId(id);
  await assertExists(itemId);
  const { data, error } = await getUserSupabase(accessToken)
    .from("shelf_items")
    .delete()
    .eq("id", itemId)
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, FORBIDDEN);
}

// 책장 주인이 실제로 있는(정지되지 않은) 회원인지 확인합니다.
// 팔로우·추천·발견 기록처럼 "그 책장에 무언가를 하는" 요청에서 씁니다.
export async function resolveShelfOwner(rawOwnerId: unknown): Promise<string> {
  if (typeof rawOwnerId !== "string" || !UUID.test(rawOwnerId)) throw new HttpError(404, SHELF_NOT_FOUND);
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("id")
    .eq("id", rawOwnerId)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, SHELF_NOT_FOUND);
  return data.id;
}

// 남의 책장 보기(비회원 포함, 읽기 전용). 주소는 책장 주인의 회원 ID입니다(/shelf/<회원 ID>).
// DB 함수가 책·감상평·팔로워 수와, 책장 옆에 놓인 추천(메모는 주인과 쓴 사람에게만)을 한 번에 돌려줍니다.
// 응답에 이메일은 싣지 않습니다.
export async function getSharedShelf(rawOwnerId: unknown, viewer?: AppUser) {
  if (typeof rawOwnerId !== "string" || !UUID.test(rawOwnerId)) throw new HttpError(404, SHELF_NOT_FOUND);
  const { data, error } = await getSupabase().rpc("chaekdeung_shelf_view", {
    p_owner_id: rawOwnerId,
    p_viewer_id: viewer?.id ?? null,
  });
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, SHELF_NOT_FOUND);
  return {
    ownerId: data.owner_id,
    ownerName: data.owner_name,
    followerCount: Number(data.follower_count),
    viewer: {
      isOwner: viewer?.id === data.owner_id,
      followId: data.viewer_follow_id === null ? null : Number(data.viewer_follow_id),
    },
    items: data.items.map(
      (item) =>
        new ShelfItem(
          item,
          Book.fromDatabase(item.book),
          shelfReview(item.review),
          item.recommended_by_name ? { name: item.recommended_by_name } : null,
        ),
    ),
    // 책장 옆에 놓여 있는 추천. 메모는 책장 주인과 쓴 사람이 볼 때만 들어 있습니다.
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

// 첫 화면: 책장 가운데 무작위 하나. 본인 책장과 방금 본 책장(exclude)은 뽑지 않습니다.
// 조건에 맞는 책장이 방금 본 것 하나뿐이면 그것을 다시 보여 주고, 하나도 없으면 null입니다.
export async function getRandomShelf(rawExclude: unknown, viewer?: AppUser) {
  const pick = async (excludeOwnerId: string | null) => {
    const { data, error } = await getSupabase().rpc("chaekdeung_random_shelf", {
      p_exclude_user_id: viewer?.id ?? null,
      p_exclude_owner_id: excludeOwnerId,
      p_min_books: RANDOM_MIN_BOOKS,
    });
    if (error) throwDatabaseError(error);
    return data;
  };
  const exclude = typeof rawExclude === "string" && UUID.test(rawExclude) ? rawExclude : null;
  const ownerId = (await pick(exclude)) ?? (exclude ? await pick(null) : null);
  return ownerId ? getSharedShelf(ownerId, viewer) : null;
}
