import HttpError from "../utils/httpError";

export interface AuthProviders {
  email: { provider: "email"; enabled: boolean };
  google: { provider: "google"; enabled: boolean };
  naver: { provider: "custom:naver"; enabled: boolean };
}

type CustomProviderSettings = {
  identifier?: string;
  provider_type?: string;
  issuer?: string;
  scopes?: string[];
  enabled?: boolean;
  email_optional?: boolean;
  pkce_enabled?: boolean;
};

async function readProviders(): Promise<AuthProviders> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) throw new Error("Supabase configuration missing");

  // 응답에는 공급자 사용 가능 여부만 포함합니다. 키·Client ID·내부 설정은 반환하지 않습니다.
  // 관리용 주소(/admin/…)는 apikey만으로는 401입니다. supabase-js처럼 Authorization: Bearer도 함께 보냅니다.
  const read = (path: string) =>
    fetch(`${url}${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(5000),
    });
  const [settingsResponse, customResponse] = await Promise.all([
    read("/auth/v1/settings"),
    // 네이버(직접 등록한 OIDC 공급자) 목록을 읽지 못해도 이메일·Google 상태까지 잃지 않도록 따로 받습니다.
    read("/auth/v1/admin/custom-providers").catch(() => null),
  ]);
  if (!settingsResponse.ok) throw new Error("Supabase Auth settings request failed");
  const settings = (await settingsResponse.json()) as {
    external?: Record<string, boolean>;
  };
  if (!settings.external) throw new Error("Invalid Supabase Auth settings response");
  const custom: { providers: CustomProviderSettings[] } = { providers: [] };
  const listed = customResponse?.ok
    ? ((await customResponse.json().catch(() => null)) as { providers?: CustomProviderSettings[] } | null)
    : null;
  if (Array.isArray(listed?.providers)) custom.providers = listed.providers;
  else
    console.warn(
      `[Auth] 네이버 로그인 설정을 읽지 못해 꺼진 것으로 답합니다 (${customResponse ? `HTTP ${customResponse.status}` : "연결 실패"}).`,
    );
  const naver = custom.providers.find(
    (provider) => provider.identifier === "custom:naver",
  );
  return {
    email: { provider: "email", enabled: settings.external.email === true },
    google: { provider: "google", enabled: settings.external.google === true },
    naver: {
      provider: "custom:naver",
      enabled:
        naver?.enabled === true &&
        naver.provider_type === "oidc" &&
        naver.issuer === "https://nid.naver.com" &&
        naver.pkce_enabled === true &&
        naver.email_optional === true &&
        naver.scopes?.includes("openid") === true,
    },
  };
}

// 앱별 60초 캐시와 진행 중인 요청 공유로 로그인 화면마다 Admin API를 호출하지 않습니다.
export function createAuthProvidersReader() {
  let cached: { data: AuthProviders; expiresAt: number } | undefined;
  let pending: Promise<AuthProviders> | undefined;
  return async (): Promise<AuthProviders> => {
    if (cached && Date.now() < cached.expiresAt) return cached.data;
    if (pending) return pending;
    pending = readProviders()
      .then((data) => {
        cached = { data, expiresAt: Date.now() + 60_000 };
        return data;
      })
      .catch(() => {
        // 장애를 공급자 비활성 상태로 오인하거나 이전 결과를 계속 제공하지 않습니다.
        throw new HttpError(503, "로그인 서비스 상태를 확인하지 못했습니다.");
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };
}
