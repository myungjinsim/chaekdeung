import { dataOf, getSupabase, getUserSupabase } from "../config/supabase";

// recommendations 표: 남의 책장에 놓고 간 책 추천(메모 포함). 이 파일은 DB 질의만 합니다.
// 메모는 책장 주인과 쓴 사람만 읽을 수 있어, 회원의 요청은 그 회원의 토큰으로 읽습니다(RLS).

// 추천 놓기와 주인의 결정은 DB 함수 한 번(=한 트랜잭션)으로 처리합니다. 규칙 검사도 함수 안에 있습니다.
export async function createRecommendation(input: { ownerId: string; recommenderId: string; bookId: number; memo: string }) {
  return (
    dataOf(
      await getSupabase().rpc("chaekdeung_create_recommendation", {
        p_owner_id: input.ownerId,
        p_recommender_id: input.recommenderId,
        p_book_id: input.bookId,
        p_memo: input.memo,
      }),
    ) ?? []
  );
}
export async function decideRecommendation(id: number, ownerId: string, action: "shelve" | "return") {
  return (
    dataOf(
      await getSupabase().rpc("chaekdeung_decide_recommendation", { p_recommendation_id: id, p_owner_id: ownerId, p_action: action }),
    ) ?? []
  );
}
// 내 책장에 놓여 있는(결정을 기다리는) 추천
export async function findPendingForOwner(accessToken: string, ownerId: string) {
  return (
    dataOf(
      await getUserSupabase(accessToken)
        .from("recommendations")
        .select("*")
        .eq("owner_id", ownerId)
        .eq("status", "pending")
        .order("created_at"),
    ) ?? []
  );
}
// 내가 놓고 온 추천
export async function findSentBy(accessToken: string, recommenderId: string) {
  return (
    dataOf(
      await getUserSupabase(accessToken)
        .from("recommendations")
        .select("*")
        .eq("recommender_id", recommenderId)
        .order("created_at", { ascending: false })
        .limit(200),
    ) ?? []
  );
}
// 관리자용: 최근 추천 전체
export async function findRecentRecommendations() {
  return (
    dataOf(await getSupabase().from("recommendations").select("*").order("created_at", { ascending: false }).limit(200)) ?? []
  );
}
export async function recommendationExists(id: number) {
  return Boolean(dataOf(await getSupabase().from("recommendations").select("id").eq("id", id).maybeSingle()));
}
// 내 책장의 책에 붙일 "누가 어떤 메모로 추천했는지"(요청자의 토큰으로 읽습니다)
export function findRecommendationCredits(accessToken: string, ids: number[]) {
  return getUserSupabase(accessToken).from("recommendations").select("id,recommender_id,memo").in("id", ids);
}
// 삭제·메모 수정은 요청자의 토큰으로 보냅니다. 권한이 없으면 RLS가 막아 0행(false/null)이 됩니다.
export async function deleteRecommendationAs(accessToken: string, id: number) {
  return Boolean(
    dataOf(await getUserSupabase(accessToken).from("recommendations").delete().eq("id", id).select("id").maybeSingle()),
  );
}
export async function updateMemoAs(accessToken: string, id: number, memo: string) {
  return dataOf(
    await getUserSupabase(accessToken).from("recommendations").update({ memo }).eq("id", id).select("*").maybeSingle(),
  );
}
