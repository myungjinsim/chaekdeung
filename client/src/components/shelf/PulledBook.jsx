import React, { useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { STATUS_LABEL, metaLine, ownerStatusLine } from "../../utils/spine";
import {
  Actions,
  Button,
  Heading,
  Muted,
  Quote,
  Tab,
  Tabs,
  TextButton,
} from "../ui";

// 뽑은 책: 책등 오른쪽에 표지와 정보 열이 펼쳐집니다. 뽑은 책(과 방금 넣은 책)에만 그립니다.
// 면은 왼쪽에서부터 드러냅니다(clip-path). 표지는 옆 책이 비켜나는 만큼 바로 드러나 빈 칸이 먼저 보이지 않고,
// 정보 글만 살짝 늦게 나타납니다.
const { shelf: S, motion: M, size } = theme;

const Panel = styled.div`
  position: absolute;
  bottom: 0;
  display: flex;
  align-items: flex-end;
  animation: pull-open ${M.open}ms ${M.ease} both;
  &[data-open="false"] {
    animation: pull-close ${M.open}ms ${M.ease} both;
    pointer-events: none;
  }
  @keyframes pull-open {
    from {
      clip-path: inset(-60px 100% -60px 0);
    }
    to {
      clip-path: inset(-60px -60px -60px 0);
    }
  }
  @keyframes pull-close {
    from {
      clip-path: inset(-60px -60px -60px 0);
    }
    to {
      clip-path: inset(-60px 100% -60px 0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
    &[data-open="false"] {
      display: none;
    }
  }
`;
// 정보 열: 면이 어느 정도 열린 뒤에 8px 밀려 들어오며 나타납니다.
const Reveal = styled.div`
  animation: pull-reveal 320ms ${M.ease} ${Math.round(M.open * 0.3)}ms both;
  [data-open="false"] > & {
    animation: pull-hide 160ms ease both;
  }
  @keyframes pull-reveal {
    from {
      opacity: 0;
      transform: translate3d(-8px, 0, 0);
    }
  }
  @keyframes pull-hide {
    to {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;
// 그림자는 뽑은 책에만. 펼침과 겹치지 않게, 다 펼쳐질 즈음 투명도로만 나타냅니다.
const Shadow = styled.i`
  position: absolute;
  bottom: 0;
  z-index: -1;
  box-shadow: 0 14px 14px rgba(17, 17, 17, 0.16);
  pointer-events: none;
  animation: pull-shadow 240ms ease ${Math.round(M.open * 0.6)}ms both;
  &[data-open="false"] {
    animation: pull-hide 120ms ease both;
  }
  @keyframes pull-shadow {
    from {
      opacity: 0;
    }
  }
`;
// 표지: 그림을 다 받기 전에는 책의 대표색 판을 깔아 둡니다.
const Cover = styled(Link)`
  position: relative;
  display: block;
  flex: none;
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
const Info = styled.div`
  display: grid;
  gap: 10px;
  align-content: end;
  width: ${S.infoWidth}px;
  margin-left: ${S.infoGap}px;
  padding-bottom: 10px;
  flex: none;
`;
const dateText = (value) => new Date(value).toLocaleDateString("ko-KR");

export default function PulledBook({
  item,
  layout,
  mode,
  open,
  coverReady,
  colored,
  ownerName,
  owned,
  busy,
  adding,
  onStatusChange,
  onRemove,
  onAdd,
}) {
  const { book, status } = item;
  // 이 화면에서 방금 "내 책장에 꽂기"를 누른 책인지
  const [justAdded, setJustAdded] = useState(false);
  const tab = open ? 0 : -1;
  return (
    <>
      <Shadow
        data-open={open}
        style={{ left: 0, width: layout.width, height: layout.height }}
      />
      <Shadow
        data-open={open}
        style={{
          left: layout.width + S.coverGap,
          width: layout.coverWidth,
          height: layout.height,
        }}
      />
      <Panel
        data-open={open}
        aria-hidden={!open}
        style={{ left: layout.width + S.coverGap }}
      >
        <Cover
          to={`/book/${book.id}`}
          tabIndex={tab}
          data-gray={!colored}
          aria-label={`${book.title} 자세히 보기`}
          style={{
            width: layout.coverWidth,
            height: layout.height,
            background: colored ? book.color : "var(--plate)",
          }}
        >
          {coverReady && <img src={book.coverUrl} alt={`${book.title} 표지`} draggable="false" />}
        </Cover>
        <Reveal>
          <Info>
            <Muted $small>{metaLine(book) || "책 정보 없음"}</Muted>
            <Heading as="strong">{book.title}</Heading>
            {mode === "view" ? (
              <>
                {/* 책장 주인이 남긴 감상평의 첫머리(서점의 추천 메모처럼) */}
                {item.review && (
                  <Quote
                    style={{
                      display: "-webkit-box",
                      WebkitLineClamp: 4,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {item.review.body}
                  </Quote>
                )}
                <Muted $small>
                  {/* 감상평이 함께 나올 때는 누구의 글인지만, 없을 때는 주인에게 어떤 책인지 풀어 씁니다. */}
                  {item.review ? `${ownerName}의 한마디` : ownerStatusLine(ownerName, status)}
                  {item.recommendedBy
                    ? ` · ${item.recommendedBy.name} 님이 추천한 책`
                    : ""}
                </Muted>
                <Actions style={{ gap: 16, marginTop: 6 }}>
                  {onAdd &&
                    (owned ? (
                      <span role="status" style={{ fontSize: size.small }}>
                        {justAdded
                          ? "내 책장에 꽂았어요 · "
                          : "내 책장에 있는 책 · "}
                        <TextButton as={Link} to="/my" $ink tabIndex={tab}>
                          내 책장 보기
                        </TextButton>
                      </span>
                    ) : (
                      <Button
                        type="button"
                        $primary
                        tabIndex={tab}
                        disabled={adding}
                        onClick={() => {
                          setJustAdded(true);
                          onAdd(item);
                        }}
                      >
                        {adding ? "꽂는 중..." : "내 책장에 꽂기"}
                      </Button>
                    ))}
                  <TextButton as={Link} to={`/book/${book.id}`} tabIndex={tab}>
                    자세히
                  </TextButton>
                </Actions>
              </>
            ) : (
              <>
                <Tabs
                  role="group"
                  aria-label="읽기 상태"
                  style={{ marginTop: 6 }}
                >
                  {Object.entries(STATUS_LABEL).map(([value, text]) => (
                    <Tab
                      key={value}
                      type="button"
                      tabIndex={tab}
                      aria-pressed={status === value}
                      disabled={busy}
                      onClick={() =>
                        status !== value && onStatusChange?.(item, value)
                      }
                    >
                      {text}
                    </Tab>
                  ))}
                </Tabs>
                <div style={{ display: "grid", gap: 2, marginTop: 4 }}>
                  {item.finishedAt && (
                    <Muted $small>다 읽은 날 {dateText(item.finishedAt)}</Muted>
                  )}
                  {item.foundFrom && (
                    <span style={{ fontSize: size.label }}>
                      {item.foundFrom.name}의 책장에서 발견
                    </span>
                  )}
                  {item.recommendedBy && (
                    <span style={{ fontSize: size.label }}>
                      {item.recommendedBy.name} 님이 추천한 책
                    </span>
                  )}
                </div>
                <Actions style={{ gap: 16, marginTop: 24 }}>
                  <Button
                    as={Link}
                    to={`/book/${book.id}`}
                    $primary
                    tabIndex={tab}
                  >
                    {item.review ? "감상평 고치기" : "감상평 쓰기"}
                  </Button>
                  {onRemove && (
                    <TextButton
                      type="button"
                      tabIndex={tab}
                      onClick={() => onRemove(item)}
                    >
                      책장에서 빼기
                    </TextButton>
                  )}
                </Actions>
              </>
            )}
          </Info>
        </Reveal>
      </Panel>
    </>
  );
}
