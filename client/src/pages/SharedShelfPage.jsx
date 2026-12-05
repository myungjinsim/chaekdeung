import React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { shelfAPI } from "../services/api";
import ShelfView from "../components/ShelfView";
import { Display, Eyebrow, Notice, Page } from "../components/ui";
import { parseShelfCode } from "../utils/spine";

// /shelf/<코드>: 코드로 여는 책장(비회원도 읽기 전용으로 볼 수 있음).
// 틀린 코드든 없는 코드든 같은 안내를 보여 줍니다.
export default function SharedShelfPage() {
  const { code: raw } = useParams();
  const { user, loading } = useAuth();
  const code = parseShelfCode(raw);
  const { data: shelf, isPending, isError, error, refetch } = useQuery({
    queryKey: ["shared-shelf", code, user?.id ?? "guest"],
    queryFn: () => shelfAPI.byCode(code),
    enabled: Boolean(code) && !loading,
    retry: false,
  });

  if (code && (isPending || loading)) return <Notice role="status">책장을 여는 중...</Notice>;
  if (!code || isError) {
    const limited = error?.response?.status === 429;
    return (
      <Page>
        <Eyebrow>책장</Eyebrow>
        <Display style={{ fontSize: "clamp(28px, 4vw, 48px)" }}>
          {limited ? "잠시 후 다시 시도해 주세요" : "이 코드로 열 수 있는 책장이 없습니다"}
        </Display>
        <p style={{ marginTop: 16, color: "var(--muted)" }}>
          {limited
            ? error.userMessage
            : "코드를 다시 확인해 주세요. 책장 주인이 코드를 새로 만들었다면 예전 코드로는 열 수 없습니다."}
        </p>
      </Page>
    );
  }
  return (
    <Page>
      <ShelfView shelf={shelf} onChanged={refetch} actions={<Link to="/">다른 책장 보기</Link>} />
    </Page>
  );
}
