import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { spineLayout } from "../../utils/spine";
import Spine from "./Spine";

// 작은 선반(팔로우한 책장 모아 보기). 책을 뽑지 않고, 줄 전체를 누르면 그 책장으로 갑니다.
const { shelf: S, layout: L } = theme;

const Rail = styled(Link)`
  display: block;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  border-bottom: ${L.line}px solid var(--ink);
  &::-webkit-scrollbar {
    display: none;
  }
`;
const Row = styled.div`
  display: flex;
  align-items: flex-end;
  gap: ${Math.round(S.gap / 2)}px;
  width: max-content;
  padding: 0 var(--side);
`;

export default function SmallShelf({ items, to, label, pxPerMm, height }) {
  const layouts = useMemo(() => items.map((item) => spineLayout(item.book, pxPerMm)), [items, pxPerMm]);
  return (
    <Rail to={to} aria-label={`${label}으로 가기`}>
      <Row style={{ height }}>
        {items.map((item, index) => (
          <Spine key={item.id} as="span" book={item.book} layout={layouts[index]} fill={100} aria-hidden="true" />
        ))}
      </Row>
    </Rail>
  );
}
