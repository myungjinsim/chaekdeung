import { dataOf, getSupabase, getUserSupabase } from "../config/supabase";
import type { SpineSubmissionRow } from "../types/database.types";

// spine_submissions 표: 책등 사진 제보(관리자가 승인·반려). 이 파일은 DB 질의만 합니다.

// 제보 넣기. "내 책장에 꽂은, 책등 사진이 없는 책"인지는 RLS가 판단합니다(42501).
// 대기 중인 내 제보가 이미 있으면 23505. 서비스가 안내하도록 결과를 그대로 돌려줍니다.
export function insertSubmissionAs(
  accessToken: string,
  submission: Pick<SpineSubmissionRow, "book_id" | "submitter_id" | "image_path" | "width_px" | "height_px">,
) {
  return getUserSupabase(accessToken).from("spine_submissions").insert(submission).select("*").single();
}
export async function findSubmissionsBy(accessToken: string, submitterId: string) {
  return (
    dataOf(
      await getUserSupabase(accessToken)
        .from("spine_submissions")
        .select("*")
        .eq("submitter_id", submitterId)
        .order("created_at", { ascending: false }),
    ) ?? []
  );
}
// 관리자용 목록(상태로 거를 수 있음)
export async function findSubmissions(status?: SpineSubmissionRow["status"]) {
  let request = getSupabase().from("spine_submissions").select("*");
  if (status) request = request.eq("status", status);
  return dataOf(await request.order("created_at", { ascending: false }).limit(300)) ?? [];
}
export async function findSubmissionById(id: number) {
  return dataOf(await getSupabase().from("spine_submissions").select("*").eq("id", id).maybeSingle());
}
// 승인: DB 함수 한 번(=한 트랜잭션)으로 책의 책등 정보 변경 + 제보 상태·처리자·시각 기록
// + 같은 책의 다른 대기 제보 반려를 처리합니다. 실패하면 서비스가 사진을 되돌리도록 결과를 그대로 돌려줍니다.
export function approveSubmission(id: number, reviewerId: string, spineUrl: string) {
  return getSupabase().rpc("chaekdeung_approve_spine_submission", {
    p_submission_id: id,
    p_reviewer_id: reviewerId,
    p_spine_url: spineUrl,
  });
}
// 반려: 대기 중인 제보만 바꿉니다(조건부 수정이라 이미 처리된 제보는 null).
export async function rejectPendingSubmission(id: number, reviewerId: string, reason: string) {
  return dataOf(
    await getSupabase()
      .from("spine_submissions")
      .update({ status: "rejected", reject_reason: reason, reviewed_by: reviewerId, reviewed_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle(),
  );
}
// 취소·삭제는 요청자의 토큰으로 보냅니다(제보자는 대기 중인 본인 제보만, 관리자는 모두).
export async function deleteSubmissionAs(accessToken: string, id: number) {
  return Boolean(
    dataOf(await getUserSupabase(accessToken).from("spine_submissions").delete().eq("id", id).select("id").maybeSingle()),
  );
}
