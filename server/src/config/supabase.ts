import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database.types";
import HttpError from "../utils/httpError";

let client: SupabaseClient<Database> | undefined;

// 서버 전용 클라이언트(Secret key). RLS를 건너뛰므로 꼭 필요한 곳에서만 씁니다:
// 토큰 검증, 공개 조회, 예스24에서 가져온 책 저장, 승인 함수 호출, 집계.
export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (
    !url ||
    !key ||
    url.includes("your-project-ref") ||
    key.includes("replace_with")
  ) {
    throw new Error("서버의 SUPABASE_URL과 SUPABASE_SECRET_KEY를 설정하세요.");
  }
  // 전역 서버 SDK가 사용자 로그인 세션을 보관·갱신하지 않도록 설정합니다.
  client = createClient<Database>(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}

// 요청한 회원의 토큰으로 Data API를 부르는 클라이언트입니다.
// Secret key와 달리 RLS 정책이 적용되므로, 누구의 책장·감상평인지는 DB가 판단합니다.
export function getUserSupabase(accessToken: string): SupabaseClient<Database> {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || key.includes("replace_with"))
    throw new Error(
      "서버의 SUPABASE_PUBLISHABLE_KEY를 설정하세요. 회원 권한(RLS) 요청에 필요합니다.",
    );
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

// 로그인하지 않은 방문자(anon)로 Data API를 부르는 클라이언트입니다. RLS 정책이 적용되므로
// 정지된 회원의 감상평처럼 "누구에게나 보이면 안 되는 행"은 DB가 걸러 줍니다.
let visitorClient: SupabaseClient<Database> | undefined;
export function getVisitorSupabase(): SupabaseClient<Database> {
  if (visitorClient) return visitorClient;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || key.includes("replace_with"))
    throw new Error("서버의 SUPABASE_PUBLISHABLE_KEY를 설정하세요. 공개 조회(RLS)에 필요합니다.");
  visitorClient = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return visitorClient;
}

// 질의 결과에서 데이터를 꺼냅니다. 오류면 사용자에게 보일 응답으로 바꿔 던집니다.
export function dataOf<T>(result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throwDatabaseError(result.error);
  return result.data;
}

export function throwDatabaseError(error: {
  code?: string;
  message: string;
}): never {
  if (error.message.includes("REVIEWER_NOT_ADMIN"))
    throw new HttpError(403, "활성 관리자만 승인할 수 있습니다.");
  if (error.message.includes("LAST_ADMIN"))
    throw new HttpError(
      409,
      "마지막 관리자의 권한을 해제하거나 계정을 비활성화할 수 없습니다.",
    );
  if (error.message.includes("USER_NOT_FOUND"))
    throw new HttpError(404, "사용자를 찾을 수 없습니다.");
  if (error.message.includes("NOT_SHELF_OWNER"))
    throw new HttpError(403, "책장 주인만 추천받은 책을 꽂거나 돌려보낼 수 있습니다.");
  if (error.message.includes("RECOMMENDATION_NOT_FOUND"))
    throw new HttpError(404, "추천을 찾을 수 없습니다.");
  if (error.message.includes("RECOMMENDATION_NOT_PENDING"))
    throw new HttpError(409, "이미 결정한 추천입니다.");
  if (error.message.includes("SELF_RECOMMENDATION"))
    throw new HttpError(400, "자기 책장에는 추천을 놓을 수 없습니다.");
  if (error.message.includes("ALREADY_ON_SHELF"))
    throw new HttpError(409, "이미 이 책장에 꽂혀 있는 책입니다.");
  if (error.message.includes("DUPLICATE_RECOMMENDATION"))
    throw new HttpError(409, "이 책은 이미 추천해 두었습니다. 책장 주인의 결정을 기다려 주세요.");
  if (error.message.includes("RECOMMENDATION_LIMIT"))
    throw new HttpError(409, "한 책장에는 결정을 기다리는 추천을 3권까지만 놓을 수 있습니다.");
  if (error.message.includes("NOT_OWN_SHELF_ITEM"))
    throw new HttpError(403, "본인 책장의 책만 옮길 수 있습니다.");
  if (error.message.includes("SHELF_ORDER_MISMATCH"))
    throw new HttpError(409, "책장이 그사이 바뀌었습니다. 새로 고친 뒤 다시 옮겨 주세요.");
  if (error.message.includes("SHELF_NOT_FOUND"))
    throw new HttpError(404, "책장을 찾을 수 없습니다.");
  if (error.message.includes("SUBMISSION_NOT_FOUND"))
    throw new HttpError(404, "책등 사진 제보를 찾을 수 없습니다.");
  if (error.message.includes("SUBMISSION_NOT_PENDING"))
    throw new HttpError(409, "대기 중인 제보만 처리할 수 있습니다.");
  if (error.message.includes("BOOK_ALREADY_HAS_SPINE"))
    throw new HttpError(409, "이 책에는 이미 책등 사진이 있습니다.");
  if (error.message.includes("INACTIVE_USER"))
    throw new HttpError(409, "비활성 계정의 권한을 변경할 수 없습니다.");
  if (error.code === "42501")
    throw new HttpError(403, "이 작업을 할 권한이 없습니다.");
  if (error.code === "23505")
    throw new HttpError(409, "이미 등록되었거나 처리된 데이터입니다.");
  if (["23502", "23503", "23514", "22P02"].includes(error.code ?? ""))
    throw new HttpError(400, "입력값 또는 참조한 데이터가 올바르지 않습니다.");
  console.error("[Supabase]", error.code ?? "request", error.message);
  throw new HttpError(503, "데이터베이스 요청에 실패했습니다.");
}
