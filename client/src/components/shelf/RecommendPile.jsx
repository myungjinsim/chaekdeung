import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { inkOn, metaLine, spineLayout } from "../../utils/spine";
import { Actions, Button, Heading, Label, Muted, Quote, TextButton } from "../ui";

// 추천받은 책: 아직 꽂힌 책이 아니므로 선반 오른쪽 끝, 선 위에 눕혀 쌓아 둡니다.
// 쌓인 모습에는 책(대표색 + 제목)과 놓고 간 사람 이름만 보이고, 메모는 책을 눌렀을 때만 그 위에 뜹니다.
//   mode="owner"   : 내 책장 — 메모를 읽고 '책장에 꽂기' 또는 '돌려보내기'를 고릅니다.
//   mode="visitor" : 남의 책장 — 누가 놓고 갔는지만 보입니다. 내가 놓은 책은 메모가 보이고 거둘 수 있습니다.
const { shelf: S, motion: M } = theme;
const L = S.lying;
export const PILE_WIDTH = S.infoWidth;

const Wrap = styled.aside`
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: ${PILE_WIDTH}px;
  height: 100%;
`;
const Detail = styled.div`
  display: grid;
  gap: 8px;
  margin-bottom: 56px;
`;
const Stack = styled.ol`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-top: 10px;
`;
const Lying = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: ${L.height}px;
  padding: 0 16px;
  border: 0;
  text-align: left;
  white-space: nowrap;
  transition: transform ${M.lift}ms ${M.ease};
  /* 누른 책은 더미에서 왼쪽으로 빠져나옵니다. */
  &[aria-expanded="true"] {
    transform: translate3d(-${L.shift}px, 0, 0);
  }
  b {
    font-family: var(--font-spine);
    font-weight: 700;
    font-size: ${L.font}px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  small {
    flex: none;
    font-size: 11px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
// 눕힌 책의 길이(원래 책의 높이)를 책마다 조금씩 다르게 합니다.
const lyingWidth = (book) => Math.round(Math.min(Math.max(spineLayout(book).height * 0.55, L.min), L.max));

export default function RecommendPile({ items, mode, openId, onToggle, busy = false, onShelve, onReturn, onWithdraw }) {
  const open = items.find((item) => item.id === openId);
  return (
    <Wrap aria-label={mode === "owner" ? "추천받은 책" : "누군가 놓고 간 책"}>
      <div aria-live="polite">
        {open && (
          <Detail>
            <Label style={{ letterSpacing: 0 }}>{open.mine ? "내가 놓고 간 책" : `${open.recommenderName} 님이 놓고 간 책`}</Label>
            <Heading as="strong">{open.book.title}</Heading>
            <Muted $small>{metaLine(open.book)}</Muted>
            {open.memo ? (
              <Quote style={{ margin: "8px 0" }}>{open.memo}</Quote>
            ) : (
              <Muted>메모는 책장 주인과 쓴 사람만 읽을 수 있습니다.</Muted>
            )}
            <Actions style={{ marginTop: 6 }}>
              {mode === "owner" && (
                <>
                  <Button type="button" $primary disabled={busy} onClick={() => onShelve?.(open)}>
                    책장에 꽂기
                  </Button>
                  <Button type="button" disabled={busy} onClick={() => onReturn?.(open)}>
                    돌려보내기
                  </Button>
                </>
              )}
              {mode === "visitor" && open.mine && (
                <Button type="button" disabled={busy} onClick={() => onWithdraw?.(open)}>
                  추천 거두기
                </Button>
              )}
              <TextButton as={Link} to={`/book/${open.book.id}`} style={{ marginLeft: 6 }}>
                책 정보
              </TextButton>
            </Actions>
          </Detail>
        )}
      </div>
      <Label style={{ textAlign: "right", letterSpacing: 0 }}>
        {mode === "owner" ? "추천받은 책" : "놓고 간 책"} {items.length}
      </Label>
      <Stack>
        {items.map((item) => (
          <li key={item.id}>
            <Lying
              type="button"
              aria-expanded={openId === item.id}
              aria-label={`${item.book.title}, ${item.mine ? "내가" : `${item.recommenderName} 님이`} 놓고 간 책`}
              onClick={() => onToggle(openId === item.id ? null : item.id)}
              style={{ width: lyingWidth(item.book), background: item.book.color, color: inkOn(item.book.color) }}
            >
              <b>{item.book.title}</b>
              <small>{item.mine ? "내가 놓음" : item.recommenderName}</small>
            </Lying>
          </li>
        ))}
      </Stack>
    </Wrap>
  );
}
