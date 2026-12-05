import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { pulledWidth, spineLayout } from "../../utils/spine";
import useShelfScale from "../../utils/useShelfScale";
import { Ghosts, Muted, Strip } from "../ui";
import BookSlot from "./BookSlot";
import RecommendPile, { PILE_WIDTH } from "./RecommendPile";
import usePullOut, { coverIsReady } from "./usePullOut";

// 책장 한 줄. 내 책장과 남의 책장(첫 화면·회원 책장)이 모두 이 컴포넌트를 씁니다.
//   mode="own"  : 내 책장 — 안 읽은 책은 무채색 판, 다 읽은 책은 책등 사진. 뽑은 자리에서 읽기 상태를 바꿉니다.
//   mode="view" : 남의 책장 — 읽기 전용. 모든 책이 책등 사진으로 보입니다.
// 선반 선은 화면 끝에서 끝까지 가고, 책이 많거나 책을 뽑아 넘치면 선반을 가로로 넘겨 봅니다.
//
// 움직임: 책의 자리를 미리 계산해 transform으로만 옮깁니다.
// (폭을 바꾸면 프레임마다 선반 전체의 배치를 다시 계산해야 해서 끊깁니다.)
const { shelf: S, motion: M, layout: L } = theme;
const HEADROOM = S.lift + 14; // 책이 올라올 자리
const DOT_ZONE = 20; // 선반 선 아래, 겹치는 책 점이 찍히는 자리
const mobileQuery = `(max-width: ${L.mobile}px)`;

const Rail = styled.div`
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: ${DOT_ZONE}px;
  margin-bottom: -${DOT_ZONE}px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  &::-webkit-scrollbar {
    display: none;
  }
`;
// 선반 선은 책 줄의 아래 테두리입니다(줄이 화면보다 짧아도 화면 폭을 채웁니다).
const Row = styled.ul`
  position: relative;
  min-width: 100%;
  border-bottom: ${L.line}px solid var(--ink);
`;
// 선반 위의 다른 것들(추천 더미, 안내 글)도 책처럼 자리를 계산해 transform으로 옮깁니다.
const Float = styled.div`
  position: absolute;
  left: 0;
  transition: transform ${M.open}ms ${M.ease};
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
const keyOf = (item) => String(item.key ?? item.id);

export default function Shelf({
  items,
  mode = "view",
  ownerName = "",
  label = "책장",
  // 내 책장
  onStatusChange,
  onRemove,
  busyKey = null,
  // 남의 책장에서 "내 책장에 꽂기"
  ownedBookIds = null,
  onAdd = null,
  addingBookId = null,
  // 선반 오른쪽 끝에 눕혀 둘 추천 책: { items, mode, busy, onShelve, onReturn, onWithdraw }
  pile = null,
  // 책이 없을 때: 점선 책등(ghosts) 또는 안내 글(emptyText)
  ghosts = false,
  emptyText = "아직 꽂힌 책이 없습니다.",
  // 선반 위 빈 곳에 띄울 안내(첫 책 꽂기, 책장이 생겼어요)
  aside = null,
  // 선반 선 아래 안내 줄
  note = "",
  openNote = "",
  pileNote = "메모는 책장 주인과 쓴 사람만 읽을 수 있습니다",
  rightNote = "",
}) {
  const scale = useShelfScale();
  const isMobile = useMedia(mobileQuery);
  const reduceMotion = useMedia("(prefers-reduced-motion: reduce)");
  const openMs = reduceMotion ? 0 : M.open;
  const side = isMobile ? L.sideMobile : L.side;
  const rowHeight = Math.round(S.maxMm * scale) + HEADROOM;

  const byKey = useMemo(() => new Map(items.map((item) => [keyOf(item), item])), [items]);
  const layouts = useMemo(() => new Map(items.map((item) => [keyOf(item), spineLayout(item.book, scale)])), [items, scale]);
  const pull = usePullOut({
    coverOf: useCallback((key) => byKey.get(key)?.book.coverUrl, [byKey]),
    openMs,
  });
  const { openKey, closingKey, moving, railRef } = pull;
  // 책마다 넘기는 함수는 한 번만 만들어, 뽑을 때 다른 책들이 다시 그려지지 않게 합니다.
  const latest = useRef({});
  latest.current = { press: pull.press, focus: pull.focus, onAdd };
  const onPress = useCallback((key) => latest.current.press(key), []);
  const onFocus = useCallback((event, key) => latest.current.focus(event, key), []);
  const addToMine = useCallback((target) => {
    setAdded((previous) => new Set(previous).add(target.book.id));
    latest.current.onAdd(target);
  }, []);
  const [openPileId, setOpenPileId] = useState(null);
  const [added, setAdded] = useState(() => new Set());
  const hasPile = Boolean(pile?.items.length);

  // 선반의 보이는 폭(추천 더미를 오른쪽 끝에 붙이는 데 씁니다)
  const [railWidth, setRailWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;
    const observer = new ResizeObserver(() => setRailWidth(rail.clientWidth));
    observer.observe(rail);
    return () => observer.disconnect();
  }, [railRef]);

  // 책들의 최종 자리를 먼저 계산합니다. 뽑은 책 뒤의 책들은 펼친 면만큼 오른쪽으로 갑니다.
  const { positions, booksRight } = useMemo(() => {
    const result = new Map();
    let x = side;
    for (const item of items) {
      const key = keyOf(item);
      const layout = layouts.get(key);
      result.set(key, x);
      x += layout.width + (key === openKey ? pulledWidth(layout) + S.tail : S.gap);
    }
    return { positions: result, booksRight: items.length ? x - S.gap : side };
  }, [items, layouts, openKey, side]);
  const ghostWidth = ghosts && !items.length ? Math.round(232 * (scale / S.pxPerMm)) : 0;
  const contentRight = booksRight + ghostWidth;
  // 선반 위 안내와 추천 더미의 자리
  const asideWidth = isMobile ? railWidth - side * 2 : 520;
  const asideX = aside ? Math.max(contentRight + 140, items.length ? railWidth * 0.53 : 0) : 0;
  const pileX = hasPile ? Math.max(contentRight + 48, railWidth - side - PILE_WIDTH) : 0;
  const totalWidth = Math.max(contentRight, aside && !isMobile ? asideX + asideWidth : 0, hasPile ? pileX + PILE_WIDTH : 0) + side;
  // 닫힐 때는 움직임이 끝난 뒤에 줄의 전체 폭을 줄입니다(가로 위치가 튀지 않게).
  const [rowWidth, setRowWidth] = useState(totalWidth);
  useEffect(() => {
    setRowWidth((previous) => Math.max(previous, totalWidth));
    const timer = setTimeout(() => setRowWidth(totalWidth), openMs + 40);
    return () => clearTimeout(timer);
  }, [totalWidth, openMs]);

  // 목록에서 사라진 책이 뽑힌 채로 남지 않게 합니다.
  useEffect(() => {
    if (openKey !== null && !byKey.has(openKey)) pull.close();
  }, [byKey, openKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 펼친 면이 화면을 벗어나면, 펼침이 끝난 뒤에 한 번만 옆으로 밀어 다 보이게 합니다.
  useEffect(() => {
    if (openKey === null) return undefined;
    const timer = setTimeout(() => {
      const rail = railRef.current;
      const layout = layouts.get(openKey);
      if (!rail || !layout) return;
      const left = positions.get(openKey) - side;
      const right = positions.get(openKey) + layout.width + pulledWidth(layout) + side;
      const behavior = reduceMotion ? "auto" : "smooth";
      if (right > rail.scrollLeft + rail.clientWidth) {
        rail.scrollTo({ left: Math.min(right - rail.clientWidth, left), behavior });
        pull.lock(380);
      } else if (left < rail.scrollLeft) {
        rail.scrollTo({ left: Math.max(left, 0), behavior });
        pull.lock(380);
      }
    }, openMs + 30);
    return () => clearTimeout(timer);
  }, [openKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 마우스를 쓰는 화면에서는, 한가할 때 이 선반의 표지를 낮은 우선순위로 미리 받아 둡니다.
  useEffect(() => {
    if (!window.matchMedia("(hover: hover)").matches || navigator.connection?.saveData) return undefined;
    const keys = items.slice(0, 30).map(keyOf);
    const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 600));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    let index = 0;
    let handle = idle(function step() {
      if (index >= keys.length) return;
      pull.warm(keys[index], "low");
      index += 1;
      handle = idle(step);
    });
    return () => cancel(handle);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const openIndex = openKey === null ? -1 : items.findIndex((item) => keyOf(item) === openKey);
  const stripLeft = openPileId !== null ? pileNote : openIndex >= 0 ? openNote || note : note;
  const stripRight = openIndex >= 0 ? `${openIndex + 1} / ${items.length}` : rightNote;

  return (
    <section aria-label={label}>
      {aside && isMobile && <div style={{ padding: `0 ${side}px 24px` }}>{aside}</div>}
      <Rail {...pull.railProps}>
        <Row data-moving={moving} style={{ width: rowWidth, height: rowHeight + L.line }}>
          {items.map((item) => {
            const key = keyOf(item);
            const state = key === openKey ? "open" : key === closingKey ? "closing" : "closed";
            return (
              <BookSlot
                key={key}
                slotKey={key}
                item={item}
                layout={layouts.get(key)}
                x={positions.get(key)}
                mode={mode}
                state={state}
                coverReady={state !== "closed" && coverIsReady(item.book.coverUrl)}
                owned={Boolean(ownedBookIds?.has(item.book.id)) || added.has(item.book.id)}
                ownerName={ownerName}
                busy={busyKey !== null && String(busyKey) === key}
                adding={addingBookId === item.book.id}
                onPress={onPress}
                onFocus={onFocus}
                onStatusChange={onStatusChange}
                onRemove={onRemove}
                onAdd={onAdd ? addToMine : null}
              />
            );
          })}
          {!items.length && (
            <Float style={{ bottom: 0, transform: `translate3d(${side}px, 0, 0)` }}>
              {ghosts ? <Ghosts height={Math.round(S.maxMm * scale)} /> : <Muted style={{ display: "block", paddingBottom: 18 }}>{emptyText}</Muted>}
            </Float>
          )}
          {aside && !isMobile && (
            <Float style={{ top: Math.round(rowHeight * 0.16), width: asideWidth, transform: `translate3d(${asideX}px, 0, 0)` }}>
              {aside}
            </Float>
          )}
          {hasPile && (
            <Float style={{ bottom: 0, height: rowHeight, transform: `translate3d(${pileX}px, 0, 0)` }}>
              <RecommendPile {...pile} openId={openPileId} onToggle={setOpenPileId} />
            </Float>
          )}
        </Row>
      </Rail>
      <Strip left={stripLeft} right={stripRight} />
    </section>
  );
}
