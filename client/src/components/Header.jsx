import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import styled from "@emotion/styled";
import { useAuth } from "../contexts/AuthContext";
import theme from "../styles/theme";
import { mobile } from "./ui";
import { usePhone } from "../utils/useMedia";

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

// ── 휴대폰 ───────────────────────────────────────────────────────────────────
// 위에는 로고와 이름(또는 로그인)만 두고, 메뉴는 화면 아래에 고정된 글자 탭으로 내립니다.
// 덜 쓰는 화면(계정, 추천과 제보, 책 찾기, 인기, 관리)은 이름을 누르면 나옵니다.
const TabBar = styled.nav`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: space-around;
  height: ${layout.tabbar}px;
  padding: 0 8px;
  border-top: 1px solid var(--hairline);
  background: var(--bg);
  font-size: ${size.small}px;
  white-space: nowrap;
  a {
    padding: 10px 6px 3px;
    margin-bottom: 7px;
    border-bottom: 1px solid transparent;
    color: var(--muted);
  }
  a[aria-current="page"] {
    color: var(--ink);
    font-weight: 500;
    border-bottom-color: var(--ink);
  }
`;
const NameButton = styled.button`
  padding: 8px 0;
  border: 0;
  background: none;
  font-size: ${size.small}px;
  color: var(--ink);
  white-space: nowrap;
`;
const MenuVeil = styled.button`
  position: fixed;
  inset: 0;
  z-index: 44;
  border: 0;
  background: none;
  cursor: default;
`;
const Menu = styled.div`
  position: absolute;
  top: ${layout.header - 10}px;
  right: var(--side);
  z-index: 45;
  display: grid;
  min-width: 150px;
  padding: 6px 0;
  border: 1px solid var(--ink);
  background: var(--drawer);
  font-size: ${size.small}px;
  a {
    padding: 10px 16px;
  }
  a[aria-current="page"] {
    font-weight: 700;
  }
`;

function PhoneHeader() {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const { pathname } = useLocation();
  // 이름을 눌러 연 메뉴. 다른 화면으로 가면(주소가 바뀌면) 닫힙니다.
  const [openAt, setOpenAt] = useState(null);
  const open = openAt === pathname;
  return (
    <>
      <Bar style={{ position: "relative" }}>
        <Logo to="/" aria-label="책등 첫 화면">
          책등
        </Logo>
        {isAuthenticated ? (
          <NameButton type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpenAt(open ? null : pathname)}>
            {user.name}
          </NameButton>
        ) : (
          <NavLink to="/login" style={{ fontSize: size.small }}>
            로그인
          </NavLink>
        )}
        {open && (
          <>
            <MenuVeil type="button" aria-label="메뉴 닫기" onClick={() => setOpenAt(null)} />
            <Menu role="menu" aria-label={`${user.name} 님의 메뉴`}>
              <NavLink role="menuitem" to="/account">
                계정
              </NavLink>
              <NavLink role="menuitem" to="/activity">
                추천과 제보
              </NavLink>
              <NavLink role="menuitem" to="/books">
                책 찾기
              </NavLink>
              <NavLink role="menuitem" to="/popular">
                인기
              </NavLink>
              {isAdmin() && (
                <NavLink role="menuitem" to="/admin">
                  관리
                </NavLink>
              )}
            </Menu>
          </>
        )}
      </Bar>
      <TabBar aria-label="주요 메뉴">
        <Link to="/" aria-current={BROWSE.test(pathname) ? "page" : undefined}>
          책장 구경
        </Link>
        <NavLink to="/my" end>
          내 책장
        </NavLink>
        <NavLink to="/following">팔로우</NavLink>
        <NavLink to="/my/quotes">모은 문장</NavLink>
      </TabBar>
    </>
  );
}

export default function Header() {
  // 휴대폰에서는 위 메뉴 대신 아래 탭을 씁니다. 넓은 화면은 그대로입니다.
  return usePhone() ? <PhoneHeader /> : <WideHeader />;
}

function WideHeader() {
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
