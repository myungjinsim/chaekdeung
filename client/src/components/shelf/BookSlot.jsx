import React, { memo } from "react";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { STATUS_LABEL, fillOf } from "../../utils/spine";
import Spine from "./Spine";
import PulledBook from "./PulledBook";

// 선반 위의 책 한 권이 차지하는 자리: 책등, 뽑았을 때의 펼친 면, 겹치는 책 점.
// 자리(x)는 선반이 계산해 주고, 여기서는 transform으로만 옮깁니다.
// memo로 감싸, 책을 뽑을 때 자리가 바뀌지 않는 책은 다시 그리지 않습니다.
const { shelf: S, motion: M, layout: L } = theme;

const Slot = styled.li`
  position: absolute;
  left: 0;
  bottom: 0;
  transition: transform ${M.open}ms ${M.ease};
  ul[data-moving="true"] > & {
    will-change: transform;
  }
  &[data-open="true"] {
    z-index: 2;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
// 책(책등 + 펼친 면). 마우스를 올리거나 뽑으면 선반에서 위로만 올라옵니다(기울이지 않음).
const Lift = styled.div`
  position: relative;
  transition: transform ${M.lift}ms ${M.ease};
  @media (hover: hover) {
    li:hover > & {
      transform: translate3d(0, -${S.lift}px, 0);
    }
  }
  li:focus-within > &,
  li[data-open="true"] > & {
    transform: translate3d(0, -${S.lift}px, 0);
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
// 겹치는 책 표시: 책등 위에는 아무것도 얹지 않고, 선반 선 아래에 작은 점을 찍습니다.
const OwnedDot = styled.i`
  position: absolute;
  bottom: -${L.line + S.dotOffset + S.dot / 2}px;
  width: ${S.dot}px;
  height: ${S.dot}px;
  border-radius: 50%;
  background: var(--accent);
  pointer-events: none;
`;

// state: "closed"(꽂혀 있음) | "open"(뽑힘) | "closing"(들어가는 중)
function BookSlot({ slotKey, item, layout, x, mode, state, coverReady, owned, ownerName, busy, adding, onPress, onFocus, onStatusChange, onRemove, onAdd }) {
  const { book, status } = item;
  const isOpen = state === "open";
  // 무채색 판(안 읽은 책)은 내 기록용이라 내 책장에서만 씁니다. 남의 책장은 모두 책등 사진으로 보여 줍니다.
  const fill = mode === "own" ? fillOf(status) : 100;
  const dot = owned && mode !== "own";
  return (
    <Slot data-slot={slotKey} data-open={isOpen} style={{ transform: `translate3d(${x}px, 0, 0)` }}>
      <Lift>
        <Spine
          type="button"
          data-spine
          book={book}
          layout={layout}
          fill={fill}
          aria-expanded={isOpen}
          aria-label={`${book.title}, ${book.author || "저자 미상"}, ${STATUS_LABEL[status] ?? ""}${dot ? ", 내 책장에도 있는 책" : ""}`}
          onClick={() => onPress(slotKey)}
          onFocus={(event) => onFocus(event, slotKey)}
        />
        {state !== "closed" && (
          <PulledBook
            item={item}
            layout={layout}
            mode={mode}
            open={isOpen}
            coverReady={coverReady}
            colored={fill === 100}
            ownerName={ownerName}
            owned={owned}
            busy={busy}
            adding={adding}
            onStatusChange={onStatusChange}
            onRemove={onRemove}
            onAdd={onAdd}
          />
        )}
      </Lift>
      {dot && <OwnedDot aria-hidden="true" style={{ left: layout.width / 2 - S.dot / 2 }} />}
    </Slot>
  );
}
export default memo(BookSlot);
