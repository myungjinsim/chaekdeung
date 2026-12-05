import { getSupabase, getUserSupabase, throwDatabaseError } from "../config/supabase";
import { profileResponse } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { objectBody, textField, uuid } from "../utils/input";

// 관리자용 회원 목록. 정지된 계정도 다시 풀 수 있도록 함께 보여 줍니다.
export async function getAllUsers() {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []).map(profileResponse);
}
// 프로필 수정은 요청자의 토큰으로 보냅니다. RLS가 본인 행만 허용하고,
// 열 권한이 이름·아바타만 허용하므로 역할(user_type)이나 활성 여부는 바꿀 수 없습니다.
export async function updateProfile(id: string, body: unknown, accessToken: string) {
  const input = objectBody(body);
  const update: { name?: string; avatar?: string } = {};
  if (input.name !== undefined)
    update.name = textField(input.name, "name", true, 80);
  if (input.avatar !== undefined)
    update.avatar = textField(input.avatar, "avatar");
  if (!Object.keys(update).length)
    throw new HttpError(400, "수정할 이름 또는 아바타를 입력하세요.");
  const { data, error } = await getUserSupabase(accessToken)
    .from("profiles")
    .update(update)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(403, "본인 프로필만 수정할 수 있습니다.");
  return profileResponse(data);
}
export async function changeUserType(id: string, value: unknown) {
  const { userType } = objectBody(value);
  if (userType !== "user" && userType !== "admin")
    throw new HttpError(400, "userType은 user 또는 admin이어야 합니다.");
  const { data, error } = await getSupabase().rpc("set_chaekdeung_user_type", {
    p_user_id: uuid(id),
    p_user_type: userType,
  });
  if (error) throwDatabaseError(error);
  return profileResponse(data![0]);
}
// 관리자용 계정 정지·해제. 마지막 관리자는 DB 함수가 정지시키지 못하게 막습니다.
export async function setUserActive(id: string, value: unknown) {
  const { isActive } = objectBody(value);
  if (typeof isActive !== "boolean")
    throw new HttpError(400, "isActive는 true 또는 false여야 합니다.");
  const { data, error } = await getSupabase().rpc("set_chaekdeung_user_active", {
    p_user_id: uuid(id),
    p_active: isActive,
  });
  if (error) throwDatabaseError(error);
  return profileResponse(data![0]);
}
export async function deactivateAccount(id: string) {
  const { error } = await getSupabase().rpc("deactivate_chaekdeung_account", {
    p_user_id: id,
  });
  if (error) throwDatabaseError(error);
}
