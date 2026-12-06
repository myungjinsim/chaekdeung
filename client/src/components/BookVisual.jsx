import React, { useRef } from "react";
import styled from "@emotion/styled";
import theme from "../styles/theme";
import { spineLayout } from "../utils/spine";
import useShelfScale from "../utils/useShelfScale";
import Spine from "./shelf/Spine";

// 선반 선 위에 선 책 한 권(책등 + 표지). 책 상세와 책등 사진 제보 화면이 함께 씁니다.
//   gray  : 꽂아만 두고 안 읽은 책 — 책등은 무채색 판, 표지는 흑백
//   reading : 그 가운데 읽는 중인 책 — 책등 판만 연한 모래색(표지는 그대로 흑백)
//   plain : 표지 그림 대신 대표색 판에 제목만(책등 사진이 없는 책의 "만든 책등" 모습)
//
// 이 두 화면은 선반 선을 화면 아래에 고정하지 않습니다. 책을 맨 위에 두고 선을 책 바로 아래에 그어,
// 화면이 세로로 길어도 책과 옆의 글 사이가 벌어지지 않게 합니다(Standing, Beside).
const { layout: L, shelf: S } = theme;

// 책이 서 있는 자리. 선반 선은 책 바로 아래에서 화면 양 끝까지 갑니다.
// (부모는 좌우 여백이 var(--side)이고 overflow-x: clip이어야 합니다.)
export const Standing = styled.div`
  position: relative;
  align-self: start;
  margin-bottom: ${L.line}px;
  &::after {
    content: "";
    position: absolute;
    top: 100%;
    left: calc(-1 * var(--side));
    width: 100vw;
    border-top: ${L.line}px solid var(--ink);
    pointer-events: none;
  }
`;
// 책 옆의 열(책 정보, 감상평, 사진 올리기). 책의 윗선에서 시작하고, 책보다 길어지면 선반 선을 지나 아래로 이어집니다.
// 그때 선이 글자 사이로 비치지 않게 바탕색으로 가립니다: 선은 그 열의 조금 앞(--over-left)에서 끝나고,
// 그 오른쪽으로는 다시 나타나지 않습니다(오른쪽 화면 끝까지 가림). 열이 책보다 짧으면 선은 화면 끝까지 그대로 보입니다.
export const Beside = styled.div`
  position: relative;
  z-index: 1;
  align-self: start;
  margin-bottom: 40px;
  /* 선을 가리는 바탕: 이 열의 높이만큼, 조금 앞에서부터 오른쪽 화면 끝까지 */
  &::before {
    content: "";
    position: absolute;
    z-index: -1;
    top: 0;
    bottom: 0;
    left: calc(-1 * var(--over-left, 25px));
    right: -100vw;
    background: var(--bg);
    pointer-events: none;
  }
`;
const Wrap = styled.div`
  display: flex;
  align-items: flex-end;
  gap: ${S.coverGap}px;
  max-width: 100%;
`;
const Cover = styled.div`
  position: relative;
  flex: none;
  overflow: hidden;
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: filter 900ms ease;
  }
  &[data-gray="true"] img {
    filter: grayscale(1) contrast(0.94) brightness(1.03);
  }
  strong {
    position: absolute;
    top: 7%;
    left: 8%;
    right: 8%;
    font-family: var(--font-title);
    font-weight: 400;
    font-size: ${theme.size.heading}px;
    line-height: 1.25;
  }
  @media (prefers-reduced-motion: reduce) {
    img {
      transition: none;
    }
  }
`;

// 책 정보를 받는 동안의 자리 표시: 책등과 표지 크기의 무채색 판(선반 선의 자리가 미리 잡힙니다).
const Ghost = styled.div`
  display: flex;
  align-items: flex-end;
  gap: ${S.coverGap}px;
  i {
    display: block;
    background: var(--plate);
    box-shadow: inset 0 0 0 1px var(--plate-line);
  }
`;
export function BookGhost() {
  const scale = useShelfScale(S.detailHeightRatio);
  const narrow = Math.min((window.innerWidth - L.sideMobile * 2) / 440, 1);
  const height = Math.round(210 * scale * narrow);
  return (
    <Ghost aria-hidden="true">
      <i style={{ width: Math.round(18 * scale * narrow), height }} />
      <i style={{ width: Math.round(148 * scale * narrow), height }} />
    </Ghost>
  );
}

export default function BookVisual({ book, gray = false, reading = false, plain = false }) {
  const scale = useShelfScale(S.detailHeightRatio);
  const narrow = Math.min((window.innerWidth - L.sideMobile * 2) / 440, 1);
  const layout = spineLayout(book, scale * narrow);
  // 다 읽음으로 바뀌어 사진이 차오르는 동안에는 아래 판의 색을 그대로 둡니다.
  const plateReading = useRef(gray && reading);
  if (gray) plateReading.current = reading;
  return (
    <Wrap>
      <Spine as="span" book={plain ? { ...book, hasSpine: false } : book} layout={layout} fill={gray ? 0 : 100} reading={plateReading.current} aria-hidden="true" />
      <Cover data-gray={gray} style={{ width: layout.coverWidth, height: layout.height, background: book.color, color: layout.ink }}>
        {plain ? <strong>{book.title}</strong> : <img src={book.coverUrl} alt={`${book.title} 표지`} />}
      </Cover>
    </Wrap>
  );
}
