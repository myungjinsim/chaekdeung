import { dataOf, getSupabase, getUserSupabase, getVisitorSupabase } from "../config/supabase";
import type { QuoteInsert, QuoteRow } from "../types/database.types";

// quotes·quote_likes 표: 책에서 옮겨 적은 문장과 좋아요. 화면에 보내는 모양(Quote)과 DB 질의를 함께 둡니다.

// 문장 한 개. 남긴 사람은 이름만 내보내고 이메일 같은 계정 정보는 내보내지 않습니다.
export default class Quote {
  id: number;
  bookId: number;
  userId: string;
  authorName: string;
  body: string;
  page: number | null;
  likeCount: number;
  createdAt: string;
  // 어느 책의 문장인지(회원이 모은 문장을 볼 때만 붙입니다)
  book?: { id: number; title: string; author: string; color: string; coverUrl: string };

  constructor(row: QuoteRow, authorName = "독자") {
    this.id = Number(row.id);
    this.bookId = Number(row.book_id);
    this.userId = row.user_id;
    this.authorName = authorName;
    this.body = row.body;
    this.page = row.page === null ? null : Number(row.page);
    this.likeCount = Number(row.like_count);
    this.createdAt = row.created_at;
  }
}

// ── DB 질의 ──────────────────────────────────────────────────────────────────
// 공개 목록 둘은 방문자 권한으로 읽습니다. 정지된 회원의 문장은 RLS 정책이 빼 줍니다.
// 책 한 권에서 모인 문장: 좋아요 많은 순, 같으면 최신 순
export async function findQuotesOfBook(bookId: number, limit: number) {
  return (
    dataOf(
      await getVisitorSupabase()
        .from("quotes")
        .select("*")
        .eq("book_id", bookId)
        .order("like_count", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit),
    ) ?? []
  );
}
// 회원 한 명이 모은 문장: 최신 순
export async function findQuotesOfUser(userId: string, limit: number) {
  return (
    dataOf(
      await getVisitorSupabase()
        .from("quotes")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit),
    ) ?? []
  );
}
export async function findQuoteById(id: number) {
  return dataOf(await getSupabase().from("quotes").select("*").eq("id", id).maybeSingle());
}
// 내가 모은 문장이 어느 책에 있는지(책 번호만). 내 책장에서 책마다 문장 수를 세는 데 씁니다.
export function findQuoteBooksOfUser(accessToken: string, userId: string) {
  return getUserSupabase(accessToken).from("quotes").select("book_id").eq("user_id", userId);
}
// 남기기. 내 책장에 없는 책(23503)은 서비스가 안내하도록 결과를 그대로 돌려줍니다.
export function insertQuoteAs(accessToken: string, quote: QuoteInsert) {
  return getUserSupabase(accessToken).from("quotes").insert(quote).select("*").single();
}
// 지우기는 요청자의 토큰으로 보냅니다. 본인 문장도 관리자도 아니면 RLS가 막아 0행(false)이 됩니다.
export async function deleteQuoteAs(accessToken: string, id: number) {
  return Boolean(dataOf(await getUserSupabase(accessToken).from("quotes").delete().eq("id", id).select("id").maybeSingle()));
}
// 좋아요. 한 사람이 한 문장에 한 번만(DB 기본 키), 자기 문장에는 불가(RLS 정책).
export async function findLikedQuoteIds(accessToken: string, userId: string) {
  const rows = dataOf(await getUserSupabase(accessToken).from("quote_likes").select("quote_id").eq("user_id", userId));
  return (rows ?? []).map((row) => Number(row.quote_id));
}
export function insertQuoteLikeAs(accessToken: string, quoteId: number, userId: string) {
  return getUserSupabase(accessToken).from("quote_likes").insert({ quote_id: quoteId, user_id: userId });
}
export async function deleteQuoteLikeAs(accessToken: string, quoteId: number, userId: string) {
  dataOf(await getUserSupabase(accessToken).from("quote_likes").delete().eq("quote_id", quoteId).eq("user_id", userId));
}
