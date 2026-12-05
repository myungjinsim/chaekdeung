import React, { useState } from "react";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import { messageOf } from "../../services/api";
import theme from "../../styles/theme";
import { Actions, Baseline, Button, ErrorText, Fill, Muted, Pad, Stack, TextButton, Textarea } from "../../components/ui";

// 관리 화면의 탭들이 함께 쓰는 부품입니다.
const Body = styled.p`
  font-size: ${theme.size.body}px;
  line-height: 1.65;
  white-space: pre-wrap;
`;

/* eslint-disable react-refresh/only-export-components -- 작은 도우미 함수를 부품과 함께 둡니다. */
export const useFail = () => (error) => toast.error(messageOf(error));
export const day = (value) => new Date(value).toLocaleDateString("ko-KR");

// 가져오는 중·실패·없음 안내(탭들이 함께 씁니다)
export function Status({ query, empty, emptyText }) {
  if (query.isPending) return <Muted role="status">가져오는 중...</Muted>;
  if (query.isError) return <ErrorText role="alert">{messageOf(query.error)}</ErrorText>;
  if (empty) return <Muted>{emptyText}</Muted>;
  return null;
}
// 탭의 본문 틀: 본문, 그리고 화면 맨 아래의 선반 선과 안내
export function TabBody({ label, left, right = null, children }) {
  return (
    <>
      <Pad as="section" aria-label={label} style={{ paddingTop: 44, paddingBottom: 48 }}>
        {children}
      </Pad>
      <Fill />
      <Baseline left={left} right={right} />
    </>
  );
}

// 글 한 편을 그 자리에서 고치는 작은 편집기(감상평, 추천 메모가 함께 씁니다).
export function EditableText({ value, maxLength, saving, onSave, onDelete, deleteLabel = "삭제" }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing)
    return (
      <>
        <Body>{value}</Body>
        <Actions style={{ marginTop: 8, gap: 18 }}>
          <TextButton
            type="button"
            $ink
            onClick={() => {
              setDraft(value);
              setEditing(true);
            }}
          >
            수정
          </TextButton>
          <TextButton type="button" onClick={onDelete}>
            {deleteLabel}
          </TextButton>
        </Actions>
      </>
    );
  return (
    <Stack $gap={10}>
      <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={maxLength} aria-label="내용 수정" />
      <Actions style={{ gap: 16 }}>
        <Button
          type="button"
          $primary
          disabled={saving || !draft.trim()}
          onClick={() => onSave(draft.trim()).then(() => setEditing(false), () => undefined)}
        >
          저장
        </Button>
        <TextButton type="button" onClick={() => setEditing(false)}>
          그만두기
        </TextButton>
      </Actions>
    </Stack>
  );
}
