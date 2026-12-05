import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../styles/theme";

// 화면 맨 아래(선반 선 아래로 내리면 보이는 곳): 덜 쓰는 화면으로 가는 링크와 글꼴·책 정보의 출처 표기
const Bar = styled.footer`
  padding: 28px var(--side) 40px;
  border-top: 1px solid var(--hairline);
  color: var(--muted);
  font-size: ${theme.size.label}px;
  line-height: 1.8;
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 26px;
    margin-bottom: 12px;
    font-size: ${theme.size.small}px;
  }
  nav a:hover {
    color: var(--ink);
  }
`;

export default function Footer() {
  return (
    <Bar>
      <nav aria-label="더 보기">
        <Link to="/books">책 찾기</Link>
        <Link to="/popular">인기</Link>
        <Link to="/activity">내 활동</Link>
      </nav>
      <p>이 페이지에는 리디주식회사에서 제공한 리디바탕 글꼴이 사용되어 있습니다.</p>
      <p>책등 글자에는 (주)부크크에서 제공한 부크크 고딕 글꼴이 사용되어 있습니다.</p>
      <p>책 정보와 표지·책등 이미지의 출처는 예스24입니다.</p>
    </Bar>
  );
}
