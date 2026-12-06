import type { Request, RequestHandler } from "express";
import { getSupabase, throwDatabaseError } from "../config/supabase";
import { profileResponse } from "../types/auth.types";
import HttpError from "../utils/httpError";
import asyncHandler from "../utils/asyncHandler";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 토큰에 적힌 회원 ID를 검증 전에 미리 읽습니다. 프로필 조회를 토큰 검증과 "동시에" 보내려는 것뿐이고,
// 이 값으로 신원을 인정하지는 않습니다(아래에서 Supabase Auth가 검증해 준 ID와 같을 때만 그 프로필을 씁니다).
function unverifiedSubject(token: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload?.sub === "string" && UUID.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

async function authenticate(req: Request, token: string) {
  const db = getSupabase();
  const findProfile = (id: string) => db.from("profiles").select("*").eq("id", id).maybeSingle();
  // 토큰 검증은 Supabase Auth에 맡깁니다. 토큰을 풀어 본 값만으로 신원을 인정하지 않습니다.
  // 검증과 프로필 조회는 서로 기다릴 필요가 없어 함께 보냅니다(요청마다 DB 왕복 한 번을 아낍니다).
  const guessedId = unverifiedSubject(token);
  const [{ data, error }, guessed] = await Promise.all([
    db.auth.getUser(token),
    guessedId ? findProfile(guessedId) : null,
  ]);
  if (error) {
    if (!error.status || error.status >= 500)
      throw new HttpError(503, "인증 서버에 연결할 수 없습니다.");
    throw new HttpError(401, "로그인이 만료되었거나 유효하지 않습니다.");
  }
  if (!data.user) throw new HttpError(401, "로그인이 필요합니다.");
  // 요청 본문의 ID가 아니라 검증 결과의 UUID로 앱 프로필을 찾습니다.
  // 미리 읽은 ID가 검증된 ID와 다르면 그 조회 결과는 버리고 검증된 ID로 다시 찾습니다.
  const result = guessed && guessedId === data.user.id ? guessed : await findProfile(data.user.id);
  if (result.error) throwDatabaseError(result.error);
  if (!result.data)
    throw new HttpError(
      403,
      "사용자 프로필이 없습니다. Supabase 스키마 설정을 확인하세요.",
    );
  if (!result.data.is_active)
    throw new HttpError(403, "정지되었거나 탈퇴한 계정입니다.");
  req.auth = profileResponse(result.data);
  req.accessToken = token;
}

const bearer = (req: Request) => req.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];

export const isAuthenticated = asyncHandler(async (req, _res, next) => {
  // HTTP는 요청마다 따로이므로 매 요청의 토큰을 읽습니다. Bearer 형식만 맞는다고 인증된 것은 아닙니다.
  const token = bearer(req);
  if (!token) throw new HttpError(401, "로그인이 필요합니다.");
  await authenticate(req, token);
  next();
});

// 비회원도 볼 수 있는 화면(남의 책장)에 씁니다. 토큰이 없으면 비회원으로 통과시키고,
// 토큰이 있으면 똑같이 검증해 "내가 팔로우했는지" 같은 정보를 붙일 수 있게 합니다.
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = bearer(req);
  if (token) await authenticate(req, token);
  next();
});

export const requireAdmin: RequestHandler = (req, _res, next) => {
  // 로그인한 사용자가 관리자 작업을 할 수 있는지는 따로 판단합니다.
  if (req.auth?.userType !== "admin")
    return next(new HttpError(403, "관리자 권한이 필요합니다."));
  next();
};
