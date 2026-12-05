import React from "react";
import styled from "@emotion/styled";
import theme from "../styles/theme";
import { spineLayout } from "../utils/spine";
import useShelfScale from "../utils/useShelfScale";
import Spine from "./shelf/Spine";

// 선반 선 위에 선 책 한 권(책등 + 표지). 책 상세와 책등 사진 제보 화면이 함께 씁니다.
//   gray  : 꽂아만 두고 안 읽은 책 — 책등은 무채색 판, 표지는 흑백
//   plain : 표지 그림 대신 대표색 판에 제목만(책등 사진이 없는 책의 "만든 책등" 모습)
const Wrap = styled.div`
  display: flex;
  align-items: flex-end;
  gap: ${theme.shelf.coverGap}px;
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

export default function BookVisual({ book, gray = false, plain = false }) {
  const scale = useShelfScale();
  const narrow = Math.min((window.innerWidth - theme.layout.sideMobile * 2) / 440, 1);
  const layout = spineLayout(book, scale * narrow);
  return (
    <Wrap>
      <Spine as="span" book={plain ? { ...book, hasSpine: false } : book} layout={layout} fill={gray ? 0 : 100} aria-hidden="true" />
      <Cover data-gray={gray} style={{ width: layout.coverWidth, height: layout.height, background: book.color, color: layout.ink }}>
        {plain ? <strong>{book.title}</strong> : <img src={book.coverUrl} alt={`${book.title} 표지`} />}
      </Cover>
    </Wrap>
  );
}
