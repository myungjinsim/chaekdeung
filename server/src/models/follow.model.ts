import { dataOf, getSupabase, getUserSupabase } from "../config/supabase";

// shelf_follows 표: 책장 팔로우. 이 파일은 DB 질의만 합니다.

// 팔로우한 책장들(책장마다 주인과 책들). DB 함수가 한 번에 모아 줍니다.
export async function findFollowedShelves(followerId: string) {
  return dataOf(await getSupabase().rpc("chaekdeung_followed_shelves", { p_follower_id: followerId })) ?? [];
}
// 팔로우. 다른 회원 이름으로는 RLS가 거절하고, 자기 책장·중복은 표의 제약이 막습니다.
// 이미 팔로우한 책장(23505)은 서비스가 처리하도록 결과를 그대로 돌려줍니다.
export function insertFollowAs(accessToken: string, followerId: string, ownerId: string) {
  return getUserSupabase(accessToken)
    .from("shelf_follows")
    .insert({ follower_id: followerId, owner_id: ownerId })
    .select("id")
    .single();
}
export async function findFollowAs(accessToken: string, followerId: string, ownerId: string) {
  return dataOf(
    await getUserSupabase(accessToken)
      .from("shelf_follows")
      .select("id")
      .eq("follower_id", followerId)
      .eq("owner_id", ownerId)
      .maybeSingle(),
  );
}
export async function deleteFollowAs(accessToken: string, id: number, followerId: string) {
  return Boolean(
    dataOf(
      await getUserSupabase(accessToken)
        .from("shelf_follows")
        .delete()
        .eq("id", id)
        .eq("follower_id", followerId)
        .select("id")
        .maybeSingle(),
    ),
  );
}
