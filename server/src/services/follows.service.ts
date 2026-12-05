import { getSupabase, getUserSupabase, throwDatabaseError } from "../config/supabase";
import Book from "../models/book.model";
import type { AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { numericId, objectBody } from "../utils/input";
import { resolveShelfOwner } from "./shelf.service";

// 팔로우한 책장 모아 보기: 책장마다 한 줄(주인 닉네임, 책들).
// 주인이 '코드로만 보기'로 바꾼 책장은 visible=false로, 책 없이 닉네임만 돌려줍니다.
export async function listFollowedShelves(user: AppUser) {
  const { data, error } = await getSupabase().rpc("chaekdeung_followed_shelves", { p_follower_id: user.id });
  if (error) throwDatabaseError(error);
  return (data ?? []).map((shelf) => ({
    followId: Number(shelf.follow_id),
    followedAt: shelf.followed_at,
    ownerName: shelf.owner_name,
    visible: shelf.visible,
    code: shelf.code,
    items: shelf.items.map((item) => ({
      id: Number(item.id),
      status: item.status,
      book: Book.fromDatabase(item.book),
    })),
  }));
}

// 팔로우. 책장 코드(주소)로 대상을 정하고, 팔로우하는 사람은 검증한 계정입니다.
// 요청자의 토큰으로 넣으므로 다른 회원 이름으로는 RLS가 거절하고, 자기 책장·중복은 표의 제약이 막습니다.
export async function follow(body: unknown, user: AppUser, accessToken: string) {
  const ownerId = await resolveShelfOwner(objectBody(body).code);
  if (ownerId === user.id) throw new HttpError(400, "자기 책장은 팔로우할 수 없습니다.");
  const db = getUserSupabase(accessToken);
  const { data, error } = await db
    .from("shelf_follows")
    .insert({ follower_id: user.id, owner_id: ownerId })
    .select("id")
    .single();
  if (error) {
    // 이미 팔로우한 책장이면 기존 팔로우를 그대로 돌려줍니다.
    if (error.code === "23505") {
      const existing = await db
        .from("shelf_follows")
        .select("id")
        .eq("follower_id", user.id)
        .eq("owner_id", ownerId)
        .maybeSingle();
      if (existing.error) throwDatabaseError(existing.error);
      if (existing.data) return { followId: Number(existing.data.id) };
    }
    throwDatabaseError(error);
  }
  return { followId: Number(data!.id) };
}

export async function unfollow(id: string, user: AppUser, accessToken: string) {
  const { data, error } = await getUserSupabase(accessToken)
    .from("shelf_follows")
    .delete()
    .eq("id", numericId(id))
    .eq("follower_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "팔로우한 책장을 찾을 수 없습니다.");
}
