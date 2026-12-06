import { dataOf, getSupabase, getUserSupabase } from "../config/supabase";
import type { ProfileRow } from "../types/database.types";

// profiles 표: 회원의 앱 프로필(닉네임, 역할, 활성 여부). 이 파일은 DB 질의만 합니다.

// 닉네임만 읽습니다(이메일 등 다른 계정 정보는 가져오지 않음).
export async function findNames(userIds: string[]) {
  const names = new Map<string, string>();
  const ids = [...new Set(userIds)];
  if (!ids.length) return names;
  const profiles = dataOf(await getSupabase().from("profiles").select("id,name").in("id", ids));
  for (const profile of profiles ?? []) names.set(profile.id, profile.name);
  return names;
}
export async function findName(userId: string) {
  return dataOf(await getSupabase().from("profiles").select("name").eq("id", userId).maybeSingle())?.name ?? null;
}
// 정지되지 않은 회원의 닉네임. 없는 회원·정지된 회원이면 null입니다.
export async function findActiveName(userId: string) {
  return (
    dataOf(await getSupabase().from("profiles").select("name").eq("id", userId).eq("is_active", true).maybeSingle())?.name ?? null
  );
}
// 정지되지 않은 회원인지(책장 주인 확인에 씁니다)
export async function findActiveProfileId(userId: string) {
  return (
    dataOf(await getSupabase().from("profiles").select("id").eq("id", userId).eq("is_active", true).maybeSingle())?.id ??
    null
  );
}
export async function findAllProfiles() {
  return dataOf(await getSupabase().from("profiles").select("*").order("created_at", { ascending: false })) ?? [];
}
// 요청자의 토큰으로 고칩니다. RLS가 본인 행만, 열 권한이 이름만 허용합니다.
export async function updateProfileAs(accessToken: string, userId: string, update: Pick<ProfileRow, "name">) {
  return dataOf(await getUserSupabase(accessToken).from("profiles").update(update).eq("id", userId).select("*").maybeSingle());
}
// 아래 셋은 서버 전용 DB 함수입니다(마지막 관리자 보호 같은 규칙은 함수 안에 있습니다).
export async function setUserType(userId: string, userType: "user" | "admin") {
  return dataOf(await getSupabase().rpc("chaekdeung_set_user_type", { p_user_id: userId, p_user_type: userType }))![0];
}
export async function setUserActive(userId: string, active: boolean) {
  return dataOf(await getSupabase().rpc("chaekdeung_set_user_active", { p_user_id: userId, p_active: active }))![0];
}
export async function deactivateAccount(userId: string) {
  dataOf(await getSupabase().rpc("chaekdeung_deactivate_account", { p_user_id: userId }));
}
