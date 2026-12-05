import React from "react";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, shelfAPI } from "../services/api";
import { formatShelfCode } from "../utils/spine";
import { TextButton } from "./ui";

// 내 책장의 주소(코드)와 공개 설정. 코드는 본인에게만 보입니다.

const Panel = styled.section`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 28px;
  align-items: baseline;
  max-width: 760px;
  padding: 18px 0;
  border-top: 1.5px solid var(--ink);
  border-bottom: 1.5px solid var(--ink);
  font-size: 14px;
  dt {
    color: var(--muted);
    white-space: nowrap;
  }
  dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 14px;
  }
  @media (max-width: 560px) {
    grid-template-columns: 1fr;
    dd {
      margin-bottom: 8px;
    }
  }
`;
const Code = styled.strong`
  font-size: 22px;
  letter-spacing: 0.14em;
  font-variant-numeric: tabular-nums;
`;
const Choice = styled.button`
  padding: 2px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--muted);
  &[aria-pressed="true"] {
    color: var(--ink);
    font-weight: 700;
    border-bottom-color: var(--ink);
  }
`;

export default function ShelfCodePanel() {
  const { checkAuthStatus } = useAuth();
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery({ queryKey: ["shelf-code"], queryFn: shelfAPI.code });
  const apply = (next) => queryClient.setQueryData(["shelf-code"], (previous) => ({ ...previous, ...next }));

  const rotate = useMutation({
    mutationFn: shelfAPI.rotateCode,
    onSuccess: (next) => {
      apply(next);
      toast.success("코드를 새로 만들었습니다. 이전 코드로는 더 이상 열 수 없습니다.");
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const visibility = useMutation({
    mutationFn: shelfAPI.setVisibility,
    onSuccess: (next) => {
      apply(next);
      checkAuthStatus().catch(() => undefined);
      toast.success(
        next.visibility === "code"
          ? "이제 코드를 아는 사람만 볼 수 있습니다. 코드도 새로 만들었습니다."
          : "이제 누구나 내 책장을 볼 수 있습니다.",
      );
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  if (isPending) return null;
  if (isError) return <p style={{ color: "var(--muted)" }}>책장 코드를 가져오지 못했습니다.</p>;

  const address = `${window.location.origin}/shelf/${data.code}`;
  const copy = async (text, done) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(done);
    } catch {
      toast.error("복사하지 못했습니다. 직접 선택해 복사해 주세요.");
    }
  };
  const changeVisibility = (next) => {
    if (next === data.visibility || visibility.isPending) return;
    if (
      next === "code" &&
      !window.confirm("'코드로만 보기'로 바꾸면 코드가 새로 만들어지고, 지금까지 알려진 주소로는 볼 수 없게 됩니다. 바꿀까요?")
    )
      return;
    visibility.mutate(next);
  };

  return (
    <Panel as="dl" aria-label="내 책장 주소와 공개 설정">
      <dt>책장 코드</dt>
      <dd>
        <Code>{formatShelfCode(data.code)}</Code>
        <TextButton type="button" onClick={() => copy(data.code, "코드를 복사했습니다.")}>
          코드 복사
        </TextButton>
        <TextButton type="button" onClick={() => copy(address, "주소를 복사했습니다.")}>
          주소 복사
        </TextButton>
        <TextButton
          type="button"
          $muted
          disabled={rotate.isPending}
          onClick={() =>
            window.confirm("코드를 새로 만들면 이전 코드와 주소는 바로 쓸 수 없게 됩니다. 새로 만들까요?") &&
            rotate.mutate()
          }
        >
          코드 새로 만들기
        </TextButton>
      </dd>
      <dt>공개 설정</dt>
      <dd role="group" aria-label="책장 공개 설정">
        <Choice type="button" aria-pressed={data.visibility === "public"} onClick={() => changeVisibility("public")}>
          누구나 보기
        </Choice>
        <Choice type="button" aria-pressed={data.visibility === "code"} onClick={() => changeVisibility("code")}>
          코드로만 보기
        </Choice>
        <span style={{ color: "var(--muted)" }}>
          {data.visibility === "public"
            ? "첫 화면에 무작위로 소개될 수 있습니다."
            : "코드를 아는 사람만 읽을 수 있습니다."}
        </span>
      </dd>
      <dt>팔로워</dt>
      <dd>{data.followerCount}명</dd>
    </Panel>
  );
}
