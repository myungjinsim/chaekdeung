import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import { Muted } from "../ui";
import SmallShelf from "./SmallShelf";

// 책장 한 줄(팔로우한 책장 모아 보기, 책장 찾기 결과): 책장 이름 + 한 줄 설명 + 작은 선반.
// 이름이나 선반을 누르면 그 책장으로 갑니다. action에는 이름 오른쪽에 둘 것(팔로우 취소 등)을 넣습니다.
const { size } = theme;

const RowHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 0 var(--side);
  h2 {
    font-family: var(--font-title);
    font-weight: 400;
    font-size: ${size.subhead + 4}px;
    line-height: 1.3;
  }
`;

export default function ShelfRow({ ownerId, ownerName, meta, action = null, items, scale, height, first = false }) {
  const to = `/shelf/${ownerId}`;
  return (
    <section aria-label={`${ownerName}의 책장`} style={{ paddingTop: first ? 18 : 42 }}>
      <RowHead>
        <h2>
          <Link to={to}>{ownerName}의 책장</Link>
        </h2>
        {action}
      </RowHead>
      <Muted $small style={{ display: "block", padding: "4px var(--side) 10px" }}>
        {meta}
      </Muted>
      <SmallShelf items={items} to={to} label={`${ownerName}의 책장`} pxPerMm={scale} height={height} />
    </section>
  );
}
