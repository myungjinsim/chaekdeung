import React, { useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { PLATE, spineLayout } from "../utils/spine";
import { Button, TextButton } from "./ui";

// 책장 옆에 눕혀 쌓아 둔 "추천받은 책" 더미입니다.
// 아직 꽂힌 책이 아니므로 세우지 않고 눕혀서, 안 읽은 책과 같은 회색 판으로 보여 주고 메모지를 붙입니다.
//   mode="owner"   : 내 책장 — 메모를 읽고 '책장에 꽂기' 또는 '돌려보내기'를 고릅니다.
//   mode="visitor" : 남의 책장 — 책과 누가 놓고 갔는지만 보입니다. 내가 놓은 책은 메모가 보이고 거둘 수 있습니다.

const Wrap = styled.aside`
  flex: none;
  width: 264px;
  align-self: flex-end;
  @media (max-width: 900px) {
    width: 100%;
    margin-top: 28px;
  }
`;
const Label = styled.p`
  font-size: 12.5px;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin-bottom: 10px;
  strong {
    color: var(--ink);
  }
`;
const Stack = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
  gap: 2px;
  border-bottom: 3px solid var(--line);
`;
const Lying = styled.button`
  position: relative;
  display: flex;
  align-items: center;
  padding: 0 46px 0 12px;
  border: 0;
  border-radius: 1px;
  text-align: left;
  white-space: nowrap;
  overflow: visible;
  transition: transform 220ms ease;
  &[aria-expanded="true"] {
    transform: translateX(12px);
  }
  span.title {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
// 책 끝에 삐져나온 메모지
const NoteTag = styled.span`
  position: absolute;
  right: -10px;
  top: -9px;
  width: 44px;
  min-height: 40px;
  padding: 5px 4px;
  background: #f3e27c;
  color: #151515;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1.2;
  white-space: normal;
  word-break: break-all;
  transform: rotate(4deg);
  box-shadow: 1px 2px 0 rgba(21, 21, 21, 0.18);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
`;
// 고른 책의 메모와 버튼은 더미 위쪽에 펼칩니다(눕힌 책들은 선반 높이에 그대로 둡니다).
const Detail = styled.div`
  margin-bottom: 18px;
  display: grid;
  gap: 8px;
  font-size: 13px;
`;
const Memo = styled.p`
  padding: 12px 14px;
  background: #f3e27c;
  color: #151515;
  font-family: var(--serif);
  font-size: 14.5px;
  line-height: 1.6;
  white-space: pre-wrap;
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
`;

export default function RecommendPile({ items, mode, busy = false, onShelve, onReturn, onWithdraw }) {
  const [openId, setOpenId] = useState(null);
  if (!items?.length) return null;
  const open = items.find((item) => item.id === openId) ?? null;

  return (
    <Wrap aria-label="추천받은 책">
      <Label>
        {mode === "owner" ? "추천받은 책" : "누군가 놓고 간 책"} <strong>{items.length}</strong>
      </Label>
      <div aria-live="polite">
        {open && (
          <Detail>
            <strong style={{ fontFamily: "var(--serif)", fontSize: 16 }}>{open.book.title}</strong>
            <span style={{ color: "var(--muted)" }}>
              {[open.book.author, open.book.publisher].filter(Boolean).join(" · ")}
            </span>
            <span>{open.mine ? "내가 놓고 간 책" : `${open.recommenderName} 님이 놓고 간 책`}</span>
            {open.memo ? (
              <Memo>{open.memo}</Memo>
            ) : (
              <span style={{ color: "var(--muted)" }}>메모는 책장 주인과 쓴 사람만 읽을 수 있습니다.</span>
            )}
            <Row>
              {mode === "owner" && (
                <>
                  <Button type="button" $solid disabled={busy} onClick={() => onShelve?.(open)}>
                    책장에 꽂기
                  </Button>
                  <Button type="button" disabled={busy} onClick={() => onReturn?.(open)}>
                    돌려보내기
                  </Button>
                </>
              )}
              {mode === "visitor" && open.mine && (
                <TextButton type="button" disabled={busy} onClick={() => onWithdraw?.(open)}>
                  추천 거두기
                </TextButton>
              )}
              <Link to={`/book/${open.book.id}`}>책 정보</Link>
            </Row>
          </Detail>
        )}
      </div>
      <Stack>
        {items.map((item) => {
          const layout = spineLayout(item.book, 360);
          const thickness = Math.min(Math.max(layout.width, 26), 44);
          return (
            <li key={item.id}>
              <Lying
                type="button"
                aria-expanded={openId === item.id}
                aria-label={`${item.book.title}, ${item.recommenderName} 님이 놓고 간 책`}
                onClick={() => setOpenId(openId === item.id ? null : item.id)}
                style={{
                  width: Math.round(Math.min(Math.max(layout.height * 0.72, 170), 236)),
                  height: thickness,
                  background: PLATE.background,
                  color: PLATE.ink,
                  boxShadow: `inset 0 0 0 1px ${PLATE.border}`,
                  fontFamily: layout.font.family,
                  fontWeight: layout.font.weight,
                  fontSize: Math.min(thickness * 0.46, 15),
                }}
              >
                <span className="title">{item.book.title}</span>
                <NoteTag aria-hidden="true">{item.recommenderName}</NoteTag>
              </Lying>
            </li>
          );
        })}
      </Stack>
    </Wrap>
  );
}

// 책장과 추천 더미를 나란히 놓습니다. 화면이 좁으면 더미가 책장 아래로 내려갑니다.
export const ShelfBoard = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 36px;
  @media (max-width: 900px) {
    display: block;
  }
`;
// 책장이 남는 너비를 모두 쓰고, 넘치면 그 안에서 가로로 스크롤되게 합니다.
export const ShelfSlot = styled.div`
  flex: 1;
  min-width: 0;
`;
