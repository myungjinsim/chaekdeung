import type { Request, RequestHandler } from "express";
import { getSupabase, throwDatabaseError } from "../config/supabase";
import { profileResponse } from "../types/auth.types";
import HttpError from "../utils/httpError";
import asyncHandler from "../utils/asyncHandler";

async function authenticate(req: Request, token: string) {
  const db = getSupabase();
  // 토큰 검증은 Supabase Auth에 맡깁니다. 토큰을 풀어 본 값만으로 신원을 인정하지 않습니다.
  const { data, error } = await db.auth.getUser(token);
  if (error) {
    if (!error.status || error.status >= 500)
      throw new HttpError(503, "인증 서버에 연결할 수 없습니다.");
    throw new HttpError(401, "로그인이 만료되었거나 유효하지 않습니다.");
  }
  if (!data.user) throw new HttpError(401, "로그인이 필요합니다.");
  // 요청 본문의 ID가 아니라 검증 결과의 UUID로 앱 프로필을 찾습니다.
  const result = await db
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .maybeSingle();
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
