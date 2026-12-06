import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { STATUS_LABEL, authorName, ownerStatusLine } from "../../utils/spine";
import { Button, Muted, Quote, Stack, Tab, Tabs, TextButton } from "../ui";

// 휴대폰에서 책을 뽑아 보는 창: 책 옆으로 펼치는 대신 화면 아래에서 올라옵니다.
// 창 밖을 누르거나, 창을 아래로 내리거나, Esc를 누르면 닫힙니다. 아래의 "이전 책 / 다음 책"으로 옆 책으로 넘어갑니다.
// 움직임은 transform으로만 만듭니다.
const { motion: M, size, sheet: T } = theme;

const Veil = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  background: var(--veil);
  opacity: 0.45;
  animation: sheet-veil 200ms ease;
  @keyframes sheet-veil {
    from {
      opacity: 0;
    }
  }
`;
const Panel = styled.aside`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 51;
  max-height: ${T.maxHeight}vh;
  max-height: ${T.maxHeight}dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 var(--side) 22px;
  border-top: 1px solid var(--ink);
  background: var(--drawer);
  transition: transform 200ms ${M.ease};
  animation: sheet-in ${M.open}ms ${M.ease};
  @keyframes sheet-in {
    from {
      transform: translate3d(0, 100%, 0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
    transition: none;
  }
`;
// 잡고 내릴 수 있다는 표시(작은 줄)
const Grip = styled.i`
  display: block;
  width: 36px;
  height: 3px;
  margin: 8px auto 20px;
  background: var(--hairline);
`;
const Top = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 16px;
`;
const Cover = styled(Link)`
  position: relative;
  display: block;
  flex: none;
  width: ${T.cover}px;
  overflow: hidden;
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  &[data-gray="true"] img {
    filter: grayscale(1) contrast(0.94) brightness(1.03);
  }
`;
const Title = styled.strong`
  display: block;
  font-family: var(--font-title);
  font-weight: 400;
  font-size: ${T.title}px;
  line-height: 1.25;
`;
const Line = styled.p`
  font-size: ${size.small}px;
  line-height: 1.5;
  color: var(--muted);
`;
const Dot = styled.i`
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 7px;
  border-radius: 50%;
  background: var(--accent);
`;
const Pager = styled.div`
  display: flex;
  justify-content: center;
  gap: 22px;
  margin-top: 18px;
`;
const dateText = (value) => new Date(value).toLocaleDateString("ko-KR");

export default function BookSheet({ item, mode, layout, ownerName, owned, justAdded, busy, adding, onStatusChange, onRemove, onAdd, onPrev, onNext, onClose }) {
  const { book, status } = item;
  const panel = useRef(null);
  const drag = useRef(null);
  // 표지를 다 받기 전에는 책의 대표색 판을 깔아 둡니다.
  const [loaded, setLoaded] = useState(null);
  const colored = mode !== "own" || status === "done";

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  // 창을 아래로 끌어 내리면 닫습니다(글이 길어 창 안을 내려 읽는 중에는 끌리지 않습니다).
  const onTouchStart = (event) => {
    if (panel.current.scrollTop > 0) return;
    drag.current = { from: event.touches[0].clientY, by: 0 };
    panel.current.style.transition = "none";
  };
  const onTouchMove = (event) => {
    if (!drag.current) return;
    drag.current.by = event.touches[0].clientY - drag.current.from;
    panel.current.style.transform = `translate3d(0, ${Math.max(drag.current.by, 0)}px, 0)`;
  };
  const onTouchEnd = () => {
    const moved = drag.current?.by ?? 0;
    drag.current = null;
    panel.current.style.transition = "";
    if (moved > T.closeBy) onClose();
    else panel.current.style.transform = "";
  };

  const detail = `/book/${book.id}`;
  return createPortal(
    <>
      <Veil onClick={onClose} />
      <Panel
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`${book.title} 뽑아 보기`}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <Grip aria-hidden="true" />
        <Top>
          <Cover
            to={detail}
            data-gray={!colored}
            aria-label={`${book.title} 자세히 보기`}
            style={{ height: Math.round((T.cover * layout.height) / layout.coverWidth), background: colored ? book.color : "var(--plate)" }}
          >
            <img
              key={book.coverUrl}
              src={book.coverUrl}
              alt={`${book.title} 표지`}
              style={{ opacity: loaded === book.coverUrl ? 1 : 0 }}
              onLoad={() => setLoaded(book.coverUrl)}
            />
          </Cover>
          <Stack $gap={6} style={{ minWidth: 0, flex: 1 }}>
            <Title>{book.title}</Title>
            <Line>
              {authorName(book.author) || "저자 미상"}
              <br />
              {[book.publisher, book.pageCount ? `${book.pageCount}쪽` : null].filter(Boolean).join(" · ")}
            </Line>
            {mode === "view" ? (
              <>
                <p style={{ marginTop: 6, fontSize: size.small, fontWeight: 700 }}>
                  {ownerStatusLine(ownerName, status)}
                  {item.recommendedBy ? ` · ${item.recommendedBy.name} 님이 추천한 책` : ""}
                </p>
                {owned && (
                  <Line role="status">
                    <Dot aria-hidden="true" />
                    {justAdded ? "내 책장에 꽂았어요" : "내 책장에도 있는 책"}
                  </Line>
                )}
              </>
            ) : (
              <>
                <Tabs role="group" aria-label="읽기 상태" style={{ marginTop: 8, gap: "6px 18px" }}>
                  {Object.entries(STATUS_LABEL).map(([value, text]) => (
                    <Tab key={value} type="button" aria-pressed={status === value} disabled={busy} onClick={() => status !== value && onStatusChange?.(item, value)}>
                      {text}
                    </Tab>
                  ))}
                </Tabs>
                {item.finishedAt && <Line>다 읽은 날 {dateText(item.finishedAt)}</Line>}
                {item.foundFrom && <Line>{item.foundFrom.name}의 책장에서 발견</Line>}
                {item.recommendedBy && <Line>{item.recommendedBy.name} 님이 추천한 책</Line>}
              </>
            )}
          </Stack>
        </Top>
        {/* 책장 주인이 남긴 감상평의 첫머리 */}
        {mode === "view" && item.review && (
          <div style={{ marginTop: 18 }}>
            <Muted $small as="p" style={{ marginBottom: 8 }}>
              {ownerName}의 한마디
            </Muted>
            <Quote style={{ display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.review.body}</Quote>
          </div>
        )}
        <Stack $gap={10} style={{ marginTop: 22 }}>
          {mode === "view" ? (
            onAdd &&
            (owned ? (
              <Button as={Link} to="/my" $block>
                내 책장 보기
              </Button>
            ) : (
              <Button type="button" $primary $block disabled={adding} onClick={() => onAdd(item)}>
                {adding ? "꽂는 중..." : "내 책장에 꽂기"}
              </Button>
            ))
          ) : (
            <Button as={Link} to={detail} $primary $block>
              {item.review ? "감상평 고치기" : "감상평 쓰기"}
            </Button>
          )}
          <Button as={Link} to={detail} $block>
            책 자세히 보기
          </Button>
        </Stack>
        <Pager>
          <TextButton type="button" disabled={!onPrev} onClick={onPrev}>
            ← 이전 책
          </TextButton>
          <TextButton type="button" disabled={!onNext} onClick={onNext}>
            다음 책 →
          </TextButton>
        </Pager>
        {mode === "own" && onRemove && (
          <p style={{ marginTop: 14, textAlign: "center" }}>
            <TextButton type="button" onClick={() => onRemove(item)}>
              책장에서 빼기
            </TextButton>
          </p>
        )}
      </Panel>
    </>,
    document.body,
  );
}
