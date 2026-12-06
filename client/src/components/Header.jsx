import React from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import styled from "@emotion/styled";
import { useAuth } from "../contexts/AuthContext";
import theme from "../styles/theme";
import { mobile } from "./ui";

const { size, layout } = theme;

// 화면 맨 위: 왼쪽에 로고, 오른쪽에 메뉴 글자와 이름. 버튼도 아래 줄도 없습니다.
const Bar = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: ${layout.header}px;
  padding: 0 var(--side);
`;
export const Logo = styled(Link)`
  font-family: var(--font-title);
  font-size: ${size.logo}px;
  line-height: 1;
`;
const Nav = styled.nav`
  display: flex;
  align-items: center;
  gap: 30px;
  font-size: ${size.small}px;
  white-space: nowrap;
  a {
    padding-bottom: 3px;
    border-bottom: 1px solid transparent;
    color: var(--muted);
  }
  a:hover,
  a[data-ink="true"] {
    color: var(--ink);
  }
  a[aria-current="page"] {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  ${mobile} {
    gap: 16px;
    font-size: ${size.label}px;
  }
`;

// "둘러보기"는 남의 책장을 구경하는 화면들을 묶습니다(첫 화면, 회원 책장, 책 찾기, 인기).
const BROWSE = /^\/($|shelf\/|shelves|books|popular)/;

export default function Header() {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const { pathname } = useLocation();
  return (
    <Bar>
      <Logo to="/" aria-label="책등 첫 화면">
        책등
      </Logo>
      <Nav aria-label="주요 메뉴">
        <Link to="/" aria-current={BROWSE.test(pathname) ? "page" : undefined}>
          둘러보기
        </Link>
        <NavLink to="/my">내 책장</NavLink>
        <NavLink to="/following">팔로우한 책장</NavLink>
        {isAuthenticated && isAdmin() && <NavLink to="/admin">관리</NavLink>}
        {isAuthenticated ? (
          <NavLink to="/account" data-ink="true">
            {user.name}
          </NavLink>
        ) : (
          <NavLink to="/login" data-ink="true">
            로그인
          </NavLink>
        )}
      </Nav>
    </Bar>
  );
}
// 메뉴 없이 로고만 두는 머리(로그인, 책장 만들기). right에는 "1 / 3" 같은 작은 표시를 둡니다.
export function PlainHeader({ right = null }) {
  return (
    <Bar>
      <Logo to="/" aria-label="책등 첫 화면">
        책등
      </Logo>
      <span style={{ fontSize: size.label, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>{right}</span>
    </Bar>
  );
}
