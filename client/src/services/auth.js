import { requireSupabase } from "../config/supabase";

// 가입·로그인·로그아웃은 우리 서버가 아니라 Supabase Auth가 맡습니다(브라우저의 Auth SDK로 직접 요청).
// 비밀번호의 저장·검증도 Supabase Auth의 일이라, 우리 서버와 DB에는 비밀번호가 지나가지 않습니다.
export const authService = {
  register: async ({ email, password, name }) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) throw error;
    return data;
  },
  login: async ({ email, password }) => {
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    return data;
  },
  // 지금 브라우저의 세션만 끝냅니다. 이미 발급된 액세스 토큰은 만료 전까지 유효할 수 있습니다.
  logout: async () => {
    const { error } = await requireSupabase().auth.signOut({ scope: "local" });
    if (error) throw error;
  },
  socialLogin: async (provider) => {
    if (!["google", "custom:naver"].includes(provider)) throw new Error("지원하지 않는 로그인 방식입니다.");
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  },
};
