import { createAuthProvidersReader } from "../services/auth-providers.service";
import asyncHandler from "../utils/asyncHandler";

// 가입·로그인·갱신·로그아웃·비밀번호 변경은 브라우저의 Supabase Auth SDK가 담당합니다.
// 서버는 "지금 쓸 수 있는 로그인 방식"과 "토큰으로 확인한 내 프로필"만 알려 줍니다.
export function createProvidersHandler() {
  const readProviders = createAuthProvidersReader();
  return asyncHandler(async (_req, res) => {
    res.set("Cache-Control", "no-store").json({ data: await readProviders() });
  });
}
export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.auth } });
});
