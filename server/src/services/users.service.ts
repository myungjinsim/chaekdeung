import * as profiles from "../models/profile.model";
import { profileResponse } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { objectBody, textField, uuid } from "../utils/input";

// 관리자용 회원 목록. 정지된 계정도 다시 풀 수 있도록 함께 보여 줍니다.
export async function getAllUsers() {
  return (await profiles.findAllProfiles()).map(profileResponse);
}
// 프로필 수정은 요청자의 토큰으로 보냅니다. RLS가 본인 행만 허용하고,
// 열 권한이 이름·아바타만 허용하므로 역할(user_type)이나 활성 여부는 바꿀 수 없습니다.
export async function updateProfile(id: string, body: unknown, accessToken: string) {
  const input = objectBody(body);
  const update: { name?: string; avatar?: string } = {};
  if (input.name !== undefined) update.name = textField(input.name, "name", true, 80);
  if (input.avatar !== undefined) update.avatar = textField(input.avatar, "avatar");
  if (!Object.keys(update).length) throw new HttpError(400, "수정할 이름 또는 아바타를 입력하세요.");
  const row = await profiles.updateProfileAs(accessToken, id, update);
  if (!row) throw new HttpError(403, "본인 프로필만 수정할 수 있습니다.");
  return profileResponse(row);
}
export async function changeUserType(id: string, value: unknown) {
  const { userType } = objectBody(value);
  if (userType !== "user" && userType !== "admin") throw new HttpError(400, "userType은 user 또는 admin이어야 합니다.");
  return profileResponse(await profiles.setUserType(uuid(id), userType));
}
// 관리자용 계정 정지·해제. 마지막 관리자는 DB 함수가 정지시키지 못하게 막습니다.
export async function setUserActive(id: string, value: unknown) {
  const { isActive } = objectBody(value);
  if (typeof isActive !== "boolean") throw new HttpError(400, "isActive는 true 또는 false여야 합니다.");
  return profileResponse(await profiles.setUserActive(uuid(id), isActive));
}
export function deactivateAccount(id: string) {
  return profiles.deactivateAccount(id);
}
