import React from "react";
import styled from "@emotion/styled";
import theme from "../../styles/theme";

// 책등 한 개. 두 겹으로 되어 있습니다: 아래는 판(읽을 책은 무채색, 읽는 중은 연한 모래색), 위는 실제 책등 사진(없으면 대표색 + 제목).
// 위 겹을 아래에서부터 드러내 "책등이 차오르게" 합니다. fill이 0이면 판만, 100이면 사진만 보입니다.
// reading이 바뀌면(읽을 책 ↔ 읽는 중) 판의 색만 부드럽게 바뀝니다.
const M = theme.motion;

const Button = styled.button`
  position: relative;
  display: block;
  padding: 0;
  border: 0;
  background: none;
  overflow: hidden;
  /* 꾹 눌러 집을 때 글자 선택이나 이미지 저장 메뉴가 뜨지 않게 합니다. */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  &:focus-visible {
    outline-offset: 2px;
  }
`;
const Layer = styled.span`
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  &[data-plate] {
    background: var(--plate);
    color: var(--plate-ink);
    box-shadow: inset 0 0 0 1px var(--plate-line);
    transition: background-color ${M.plate}ms ease;
  }
  &[data-plate][data-reading="true"] {
    background: var(--plate-reading);
  }
  &[data-fill] {
    clip-path: inset(calc(100% - var(--fill, 0%)) 0 0 0);
    transition: clip-path ${M.fill}ms ${M.ease};
  }
  @media (prefers-reduced-motion: reduce) {
    &[data-fill],
    &[data-plate] {
      transition: none;
    }
  }
`;
// 제목은 책등을 따라 위에서 아래로, 옆으로 눕혀 적습니다(부크크 고딕 Bold).
const Title = styled.span`
  font-family: var(--font-spine);
  font-weight: 700;
  writing-mode: vertical-rl;
  text-orientation: sideways;
  white-space: nowrap;
  overflow: hidden;
  line-height: 1;
  max-height: 100%;
`;
const Photo = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  display: block;
`;

export default function Spine({ book, layout, fill = 100, reading = false, as = "button", style = null, ...rest }) {
  const title = (
    <Title style={{ fontSize: layout.fontSize, paddingTop: Math.round(layout.height * 0.045) }}>{book.title}</Title>
  );
  return (
    <Button as={as} style={{ width: layout.width, height: layout.height, "--fill": `${fill}%`, ...style }} {...rest}>
      <Layer data-plate data-reading={reading}>
        {title}
      </Layer>
      <Layer data-fill aria-hidden="true" style={{ background: book.color, color: layout.ink }}>
        {book.hasSpine ? <Photo src={book.spineUrl} alt={`${book.title} 책등`} loading="lazy" decoding="async" draggable="false" /> : title}
      </Layer>
    </Button>
  );
}
