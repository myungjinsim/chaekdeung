import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { PLATE, STATUS_LABEL, fillOf, spineLayout } from "../utils/spine";
import { useSpinePhotos } from "../utils/spinePhotos";

// 책장 한 줄. 내 책장, 남의 책장, 둘러보기 TOP이 모두 이 컴포넌트를 씁니다.
//   mode="own"     : 내 책장 — 안 읽은 책은 회색 판, 다 읽은 책은 책등 사진. 펼친 자리에서 읽기 상태를 바꿉니다.
//   mode="view"    : 남의 책장 — 읽기 전용. 읽기 상태와 상관없이 모두 책등 사진으로 보이고, 상태는 글자로만 알려 줍니다.
//   mode="catalog" : 읽기 상태가 없는 책 목록(인기 TOP 등) — 모두 책등 사진으로 보입니다.
// 책등에 마우스를 올리면 책이 살짝 올라오고(뽑아 드는 느낌), 잠깐 머물면 그 자리에서 펼쳐져
// 표지와 책 정보가 나옵니다. 휴대폰은 한 번 누르면, 키보드는 초점을 주면(좌우 화살표로 이동) 펼쳐집니다.

const OPEN_DELAY = 240; // 스치기만 할 때는 올라왔다 내려가기만 하도록, 잠깐 머물러야 펼칩니다.
const SWITCH_LOCK = 430; // 펼쳐지며 책들이 밀리는 동안에는 다른 책을 펼치지 않습니다.
const INFO_WIDTH = 208; // 펼친 면의 책 정보 너비(휴대폰 폭에서는 172)

const Rail = styled.div`
  position: relative;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  scrollbar-color: var(--ink) transparent;
  padding-bottom: 18px;
  -webkit-overflow-scrolling: touch;
`;
const Row = styled.ul`
  display: flex;
  align-items: flex-end;
  gap: 2px;
  list-style: none;
  margin: 0;
  padding: 26px 0 0;
  width: max-content;
  min-width: 100%;
  border-bottom: 3px solid var(--line);
`;
// 책 한 권의 자리
const Slot = styled.li`
  position: relative;
  flex: none;
`;
// 책(책등 + 펼친 면). 마우스를 올리거나 펼치면 선반에서 살짝 올라옵니다(뽑아 드는 느낌).
const Lift = styled.div`
  display: flex;
  align-items: flex-end;
  transition:
    transform 200ms cubic-bezier(0.2, 0.7, 0.2, 1),
    filter 200ms ease;
  @media (hover: hover) {
    li:hover > & {
      transform: translateY(-10px) rotate(-0.6deg);
      filter: drop-shadow(0 12px 8px rgba(21, 21, 21, 0.22));
    }
  }
  li:focus-within > &,
  li[data-open="true"] > & {
    transform: translateY(-10px);
    filter: drop-shadow(0 12px 8px rgba(21, 21, 21, 0.22));
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
    li > &,
    li:hover > &,
    li:focus-within > &,
    li[data-open="true"] > & {
      transform: none;
      filter: none;
    }
  }
`;
// 내 책장에도 있는 책이라는 표시: 남의 책장을 볼 때, 그 책등 바로 아래 선반 선 밑에 찍는 작은 점.
// 책등 사진 위에는 아무것도 얹지 않습니다.
const OwnedDot = styled.i`
  position: absolute;
  bottom: -15px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ink);
  pointer-events: none;
`;
const Spine = styled.button`
  position: relative;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 1px;
  background: none;
  overflow: hidden;
  transform-origin: bottom center;
  transition:
    transform 360ms cubic-bezier(0.2, 0.7, 0.2, 1),
    margin 360ms cubic-bezier(0.2, 0.7, 0.2, 1);
  &:focus-visible {
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
// 책등은 두 겹입니다. 아래는 회색 판(안 읽은 책), 위는 색 또는 실제 책등 사진(다 읽은 책).
// 위 겹을 아래에서부터 드러내 "색이 차오르게" 합니다.
const Layer = styled.span`
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 13px 0;
  &[data-fill] {
    clip-path: inset(calc(100% - var(--fill, 0%)) 0 0 0);
    transition: clip-path 1100ms cubic-bezier(0.22, 0.8, 0.2, 1);
  }
  @media (prefers-reduced-motion: reduce) {
    &[data-fill] {
      transition: none;
    }
  }
`;
// 제목은 책등을 따라 위에서 아래로, 옆으로 눕혀 적습니다.
const SpineTitle = styled.span`
  writing-mode: vertical-rl;
  text-orientation: sideways;
  white-space: nowrap;
  overflow: hidden;
  line-height: 1;
  max-height: 100%;
`;
const SpinePhoto = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  display: block;
`;
const Open = styled.div`
  flex: none;
  overflow: hidden;
  transition: width 360ms cubic-bezier(0.2, 0.7, 0.2, 1);
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
const OpenInner = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 14px;
  padding: 0 16px 0 4px;
`;
const Cover = styled(Link)`
  flex: none;
  display: block;
  position: relative;
  overflow: hidden;
  background: var(--paper-deep);
  text-decoration: none;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: filter 900ms ease;
  }
  &[data-gray="true"] img {
    filter: grayscale(1) contrast(0.92) brightness(1.04);
  }
  @media (prefers-reduced-motion: reduce) {
    img {
      transition: none;
    }
  }
`;
const Info = styled.div`
  flex: none;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 6px;
  padding-bottom: 2px;
  font-size: 12.5px;
  line-height: 1.5;
`;
const InfoTitle = styled.strong`
  font-family: var(--serif);
  font-size: 17px;
  font-weight: 400;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;
const Meta = styled.span`
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;
const Excerpt = styled.span`
  font-family: var(--serif);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  border-left: 2px solid var(--ink);
  padding-left: 8px;
`;
const StatusRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  margin-top: 2px;
`;
const StatusButton = styled.button`
  padding: 2px 0;
  border: 0;
  background: none;
  font-size: 12.5px;
  color: var(--muted);
  border-bottom: 1.5px solid transparent;
  &[aria-pressed="true"] {
    color: var(--ink);
    font-weight: 700;
    border-bottom-color: var(--ink);
  }
  &:disabled {
    cursor: progress;
  }
`;
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: center;
  margin-top: 4px;
`;
const DetailLink = styled(Link)`
  display: inline-block;
  padding: 5px 10px;
  border: 1.5px solid var(--ink);
  font-weight: 700;
  font-size: 12.5px;
  text-decoration: none;
  &:hover {
    background: var(--ink);
    color: var(--paper);
  }
`;
const AddButton = styled.button`
  padding: 5px 10px;
  border: 1.5px solid var(--ink);
  background: var(--ink);
  color: var(--paper);
  font-weight: 700;
  font-size: 12.5px;
  &:hover:not(:disabled) {
    background: transparent;
    color: var(--ink);
  }
  &:disabled {
    opacity: 0.5;
    cursor: progress;
  }
`;
const QuietButton = styled.button`
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  font-size: 12px;
  text-decoration: underline;
`;
const Empty = styled.p`
  padding: 56px 0 18px;
  border-bottom: 3px solid var(--line);
  color: var(--muted);
`;

function useShelfHeight() {
  const query = "(max-width: 640px)";
  const [small, setSmall] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setSmall(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return { shelfHeight: small ? 300 : 440, infoWidth: small ? 172 : INFO_WIDTH };
}

function metaLine(book) {
  return [book.author, book.publisher, book.pageCount ? `${book.pageCount}쪽` : null].filter(Boolean).join(" · ");
}

export default function Shelf({
  items,
  mode = "view",
  onStatusChange,
  onRemove,
  busyKey = null,
  emptyText = "아직 꽂힌 책이 없습니다.",
  label = "책장",
  // 남의 책장·인기 TOP에서 "내 책장에 꽂기"를 쓸 때 넘깁니다.
  ownedBookIds = null,
  onAdd = null,
  addingBookId = null,
}) {
  const { shelfHeight, infoWidth } = useShelfHeight();
  const photosOn = useSpinePhotos();
  const [openKey, setOpenKey] = useState(null);
  const [seen, setSeen] = useState(() => new Set());
  // 이 화면에서 방금 "내 책장에 꽂기"를 누른 책(그 자리에서 확인 문구를 보여 주려고 기억합니다)
  const [added, setAdded] = useState(() => new Set());
  const openTimer = useRef(null);
  const closeTimer = useRef(null);
  const waitingFor = useRef(null);
  const lockUntil = useRef(0);
  const lastPointer = useRef("mouse");
  const railRef = useRef(null);

  const layouts = useMemo(
    () => new Map(items.map((item) => [item.key, spineLayout(item.book, shelfHeight)])),
    [items, shelfHeight],
  );

  const open = useCallback((key) => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    waitingFor.current = null;
    lockUntil.current = performance.now() + SWITCH_LOCK;
    setOpenKey(key);
    if (key !== null) setSeen((previous) => (previous.has(key) ? previous : new Set(previous).add(key)));
  }, []);

  useEffect(
    () => () => {
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    },
    [],
  );
  // 목록에서 사라진 책이 펼쳐진 채로 남지 않게 합니다.
  useEffect(() => {
    if (openKey !== null && !items.some((item) => item.key === openKey)) setOpenKey(null);
  }, [items, openKey]);

  // 마우스: 책등 위에 잠깐 머물면 펼칩니다.
  const hover = (event, key) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(closeTimer.current);
    if (key === openKey || waitingFor.current === key) return;
    if (performance.now() < lockUntil.current) return;
    clearTimeout(openTimer.current);
    waitingFor.current = key;
    openTimer.current = setTimeout(() => open(key), OPEN_DELAY);
  };
  const leaveRail = (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(openTimer.current);
    waitingFor.current = null;
    closeTimer.current = setTimeout(() => open(null), 320);
  };
  // 휴대폰·키보드: 책등을 누르면 펼치고, 다시 누르면 닫습니다.
  const press = (key) => {
    if (lastPointer.current === "mouse") open(key);
    else open(openKey === key ? null : key);
  };
  const focusSpine = (event, key) => {
    if (event.target.matches(":focus-visible") && openKey !== key) open(key);
  };

  // 펼친 책(표지와 정보)이 선반의 보이는 범위를 벗어나면, 선반을 옆으로 밀어 다 보이게 합니다.
  // 펼쳐지는 움직임이 끝난 뒤의 너비로 계산해야 하므로, 끝날 즈음과 조금 뒤에 한 번씩 맞춥니다.
  useEffect(() => {
    if (openKey === null) return undefined;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reveal = () => {
      const rail = railRef.current;
      const slot = rail?.querySelector(`[data-slot="${CSS.escape(String(openKey))}"]`);
      if (!rail || !slot) return;
      const railBox = rail.getBoundingClientRect();
      const slotBox = slot.getBoundingClientRect();
      const behavior = reduce ? "auto" : "smooth";
      const overflow = slotBox.right + 16 - railBox.right;
      if (overflow > 0) {
        // 왼쪽 끝(책등)이 가려지지 않는 만큼만 밉니다.
        rail.scrollBy({ left: Math.min(overflow, slotBox.left - railBox.left), behavior });
      } else if (slotBox.left < railBox.left) {
        rail.scrollBy({ left: slotBox.left - railBox.left - 12, behavior });
      } else {
        return;
      }
      lockUntil.current = performance.now() + SWITCH_LOCK;
    };
    const timers = [setTimeout(reveal, reduce ? 0 : 400), setTimeout(reveal, reduce ? 60 : 820)];
    return () => timers.forEach(clearTimeout);
  }, [openKey]);

  if (!items.length) return <Empty>{emptyText}</Empty>;

  return (
    <Rail
      ref={railRef}
      onPointerLeave={leaveRail}
      onPointerDown={(event) => {
        lastPointer.current = event.pointerType;
      }}
      onKeyDown={(event) => {
        lastPointer.current = "keyboard";
        if (event.key === "Escape") open(null);
        // 좌우 화살표로 책등 사이를 옮겨 다닙니다(초점이 간 책이 펼쳐집니다).
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        if (!event.target.matches("[data-spine]")) return;
        const spines = [...event.currentTarget.querySelectorAll("[data-spine]")];
        const next = spines[spines.indexOf(event.target) + (event.key === "ArrowRight" ? 1 : -1)];
        if (next) {
          event.preventDefault();
          next.focus();
        }
      }}
    >
      <Row aria-label={label} style={{ height: shelfHeight + 29 }}>
        {items.map((item) => {
          const { book, status } = item;
          const layout = layouts.get(item.key);
          const isOpen = openKey === item.key;
          // 회색 판(안 읽은 책)은 내 기록용이라 내 책장에서만 씁니다.
          // 남의 책장과 인기 TOP은 서가를 구경하듯 모든 책을 책등 사진(또는 색)으로 보여 줍니다.
          const fill = mode === "own" ? fillOf(status) : 100;
          const colored = fill === 100;
          const openWidth = layout.coverWidth + infoWidth + 14 + 20;
          const tilt = isOpen ? 0 : layout.tilt;
          // 기울어진 책은 윗부분이 기운 쪽으로 넘어가므로, 옆 책을 가리지 않게 그만큼 자리를 비워 둡니다.
          const lean = Math.abs(tilt) ? Math.round(layout.height * Math.sin((Math.abs(tilt) * Math.PI) / 180)) : 0;
          const titleStyle = {
            fontFamily: layout.font.family,
            fontWeight: layout.font.weight,
            letterSpacing: layout.font.spacing,
            fontSize: layout.fontSize,
          };
          // 다 읽은 책: 사진 보기가 켜져 있고 책등 사진이 있으면 사진으로, 아니면 대표색 + 제목으로.
          const showPhoto = photosOn && book.hasSpine;
          const statusText = mode === "catalog" ? "" : `, ${STATUS_LABEL[status]}`;
          const owned = Boolean(ownedBookIds?.has(book.id));
          return (
            <Slot
              key={item.key}
              data-slot={item.key}
              data-open={isOpen}
              onPointerEnter={(event) => hover(event, item.key)}
              onPointerMove={(event) => hover(event, item.key)}
            >
              {owned && mode !== "own" && <OwnedDot aria-hidden="true" style={{ left: layout.width / 2 - 4 }} />}
              <Lift>
              <Spine
                type="button"
                data-spine
                aria-expanded={isOpen}
                aria-label={`${book.title}, ${book.author || "저자 미상"}${statusText}${owned && mode !== "own" ? ", 내 책장에도 있는 책" : ""}`}
                onClick={() => press(item.key)}
                onFocus={(event) => focusSpine(event, item.key)}
                style={{
                  width: layout.width,
                  height: layout.height,
                  "--fill": `${fill}%`,
                  transform: tilt ? `rotate(${tilt}deg)` : "none",
                  transformOrigin: tilt > 0 ? "bottom right" : "bottom left",
                  marginRight: tilt > 0 ? lean + 2 : 0,
                  marginLeft: tilt < 0 ? lean + 2 : 0,
                }}
              >
                <Layer style={{ background: PLATE.background, color: PLATE.ink, boxShadow: `inset 0 0 0 1px ${PLATE.border}` }}>
                  <SpineTitle style={titleStyle}>{book.title}</SpineTitle>
                </Layer>
                <Layer data-fill aria-hidden="true" style={{ background: book.color, color: layout.ink }}>
                  {showPhoto ? (
                    <SpinePhoto src={book.spineUrl} alt="" loading="lazy" draggable="false" />
                  ) : (
                    <SpineTitle style={titleStyle}>{book.title}</SpineTitle>
                  )}
                </Layer>
              </Spine>
              <Open style={{ width: isOpen ? openWidth : 0 }} aria-hidden={!isOpen}>
                <OpenInner style={{ width: openWidth, height: layout.height }}>
                  <Cover
                    to={`/book/${book.id}`}
                    tabIndex={isOpen ? 0 : -1}
                    data-gray={!colored}
                    aria-label={`${book.title} 자세히 보기`}
                    style={{ width: layout.coverWidth, height: layout.height }}
                  >
                    {seen.has(item.key) && <img src={book.coverUrl} alt="" draggable="false" />}
                  </Cover>
                  <Info style={{ width: infoWidth }}>
                    <InfoTitle>{book.title}</InfoTitle>
                    <Meta>{metaLine(book) || "책 정보 없음"}</Meta>
                    {mode === "view" && <Meta as="strong" style={{ color: "var(--ink)" }}>{STATUS_LABEL[status]}</Meta>}
                    {item.recommendedBy && <Meta>{item.recommendedBy.name} 님이 추천한 책</Meta>}
                    {/* 남의 책장: 책장 주인이 남긴 감상평의 첫머리를 먼저 보여 줍니다(서점의 추천 메모처럼). */}
                    {mode === "view" && item.review && <Excerpt>{item.review.body}</Excerpt>}
                    {mode === "own" && (
                      <StatusRow role="group" aria-label="읽기 상태">
                        {Object.entries(STATUS_LABEL).map(([value, text]) => (
                          <StatusButton
                            key={value}
                            type="button"
                            tabIndex={isOpen ? 0 : -1}
                            aria-pressed={status === value}
                            disabled={busyKey === item.key}
                            onClick={() => status !== value && onStatusChange?.(item, value)}
                          >
                            {text}
                          </StatusButton>
                        ))}
                      </StatusRow>
                    )}
                    {mode === "catalog" && book.shelfCount !== undefined && (
                      <Meta as="strong" style={{ color: "var(--ink)" }}>
                        {book.shelfCount}명의 책장에 꽂힘 · 감상평 {book.reviewCount ?? 0}편
                      </Meta>
                    )}
                    <Actions>
                      {mode !== "own" &&
                        onAdd &&
                        (owned ? (
                          added.has(book.id) ? (
                            <Meta as="span" role="status" style={{ color: "var(--ink)" }}>
                              내 책장에 꽂았어요 ·{" "}
                              <Link to="/my" tabIndex={isOpen ? 0 : -1}>
                                내 책장 보기
                              </Link>
                            </Meta>
                          ) : (
                            <Meta as="span">내 책장에 있는 책</Meta>
                          )
                        ) : (
                          <AddButton
                            type="button"
                            tabIndex={isOpen ? 0 : -1}
                            disabled={addingBookId === book.id}
                            onClick={() => {
                              setAdded((previous) => new Set(previous).add(book.id));
                              onAdd(item);
                            }}
                          >
                            {addingBookId === book.id ? "꽂는 중..." : "내 책장에 꽂기"}
                          </AddButton>
                        ))}
                      <DetailLink to={`/book/${book.id}`} tabIndex={isOpen ? 0 : -1}>
                        {mode === "own" ? (item.review ? "감상평 고치기" : "감상평 쓰기") : "자세히"}
                      </DetailLink>
                      {mode === "own" && onRemove && (
                        <QuietButton type="button" tabIndex={isOpen ? 0 : -1} onClick={() => onRemove(item)}>
                          책장에서 빼기
                        </QuietButton>
                      )}
                    </Actions>
                  </Info>
                </OpenInner>
              </Open>
              </Lift>
            </Slot>
          );
        })}
      </Row>
    </Rail>
  );
}
