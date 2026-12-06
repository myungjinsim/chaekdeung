import React, { useRef, memo } from "react";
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
  /* 순서 바꾸기: 다른 책은 조금 빠르게 자리를 내주고, 집힌 책은 포인터를 그대로 따라갑니다. */
  ul[data-dragging="true"] > & {
    transition-duration: ${M.shift}ms;
    will-change: transform;
  }
  &[data-drag] {
    z-index: 5;
  }
  ul[data-dragging="true"] > &[data-drag="pointer"] {
    transition: none;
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
  li[data-open="true"] > &,
  li[data-drag] > & {
    transform: translate3d(0, -${S.lift}px, 0);
  }
  /* 책을 끄는 동안에는 지나가는 자리의 다른 책이 올라오지 않게 합니다. */
  ul[data-dragging="true"] > li:not([data-drag]) > & {
    transform: none;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
// 집힌 책의 그림자(투명도로만 나타납니다)
const DragShadow = styled.i`
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: -1;
  box-shadow: 0 14px 14px rgba(17, 17, 17, 0.16);
  pointer-events: none;
  animation: drag-shadow ${M.lift}ms ease both;
  @keyframes drag-shadow {
    from {
      opacity: 0;
    }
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
// drag : 순서를 바꾸려고 집힌 책이면 "pointer"(끄는 중) 또는 "keyboard", 아니면 null
// sheet: 휴대폰에서는 책 옆으로 펼치지 않습니다(뽑은 책은 선반이 아래에서 올라오는 창으로 보여 줍니다).
function BookSlot({ slotKey, item, layout, x, mode, state, drag, sheet = false, describedBy, coverReady, owned, ownerName, busy, adding, onPress, onFocus, onStatusChange, onRemove, onAdd }) {
  const { book, status } = item;
  const isOpen = state === "open";
  // 판(읽을 책은 무채색, 읽는 중은 모래색)은 내 기록용이라 내 책장에서만 씁니다. 남의 책장은 모두 책등 사진으로 보여 줍니다.
  const fill = mode === "own" ? fillOf(status) : 100;
  // 다 읽음으로 바뀌어 사진이 차오르는 동안에는 아래 판의 색을 그대로 둡니다(마지막으로 보이던 판의 색을 기억).
  const plateReading = useRef(status === "reading");
  if (status !== "done") plateReading.current = status === "reading";
  const reading = mode === "own" && plateReading.current;
  const dot = owned && mode !== "own";
  return (
    <Slot
      data-slot={slotKey}
      data-open={isOpen}
      data-drag={drag ?? undefined}
      // 끄는 동안의 가로 위치는 줄(ul)의 --drag-x 변수가 정합니다(useReorder가 프레임마다 바꿈).
      style={{ transform: `translate3d(${drag === "pointer" ? `var(--drag-x, ${x}px)` : `${x}px`}, 0, 0)` }}
    >
      <Lift>
        {drag && <DragShadow style={{ width: layout.width, height: layout.height }} />}
        <Spine
          type="button"
          data-spine
          book={book}
          layout={layout}
          fill={fill}
          reading={reading}
          aria-expanded={isOpen}
          aria-describedby={describedBy}
          aria-label={`${book.title}, ${book.author || "저자 미상"}, ${STATUS_LABEL[status] ?? ""}${dot ? ", 내 책장에도 있는 책" : ""}`}
          onClick={() => onPress(slotKey)}
          onFocus={(event) => onFocus(event, slotKey)}
        />
        {state !== "closed" && !sheet && (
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
