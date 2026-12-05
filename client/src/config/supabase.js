import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const authConfigured = Boolean(
  url &&
    key &&
    !url.includes("your-project-ref") &&
    !key.includes("replace_with"),
);
export const supabase = authConfigured
  ? createClient(url, key, {
      auth: {
        // 새로고침해도 로그인이 유지되도록 세션을 브라우저에 보관하고, 만료 전에 새 토큰을 받아 둡니다.
        persistSession: true,
        autoRefreshToken: true,
        // 소셜 로그인에서 돌아오는 전용 화면(/auth/callback)은 코드 교환을 직접 처리합니다.
        detectSessionInUrl: window.location.pathname !== "/auth/callback",
        flowType: "pkce",
      },
    })
  : null;
export function requireSupabase() {
  if (!supabase)
    throw new Error(
      "클라이언트의 Supabase URL과 Publishable key를 설정하세요.",
    );
  return supabase;
}
