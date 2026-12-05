import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";

const Bar = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 28px;
  padding: 18px var(--gutter) 14px;
  max-width: 1480px;
  margin: 0 auto 28px;
  border-bottom: 1.5px solid var(--ink);
`;
const Wordmark = styled(Link)`
  font-family: var(--serif);
  font-weight: 400;
  font-size: 26px;
  letter-spacing: -0.04em;
  line-height: 1;
  text-decoration: none;
`;
const Nav = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  flex: 1;
  font-size: 14px;
  a {
    text-decoration: none;
    padding: 2px 0;
    border-bottom: 2px solid transparent;
  }
  a.active {
    font-weight: 700;
    border-bottom-color: var(--ink);
  }
`;
const Side = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 16px;
  font-size: 14px;
`;
const Quiet = styled.button`
  padding: 0;
  border: 0;
  background: none;
  text-decoration: underline;
  text-underline-offset: 3px;
`;

export default function Header() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const signOut = async () => {
    try {
      await logout();
      navigate("/");
    } catch {
      toast.error("로그아웃하지 못했습니다. 다시 시도해 주세요.");
    }
  };

  return (
    <Bar>
      <Wordmark to="/" aria-label="책등 첫 화면">
        책등
      </Wordmark>
      <Nav aria-label="주요 메뉴">
        {isAuthenticated && <NavLink to="/my">내 책장</NavLink>}
        {isAuthenticated && <NavLink to="/following">팔로우한 책장</NavLink>}
        <NavLink to="/books">책 둘러보기</NavLink>
        <NavLink to="/popular">인기</NavLink>
        {isAuthenticated && isAdmin() && <NavLink to="/admin">관리자</NavLink>}
      </Nav>
      <Side>
        {isAuthenticated ? (
          <>
            <Link to="/account">{user.name}</Link>
            <Quiet type="button" onClick={signOut}>
              로그아웃
            </Quiet>
          </>
        ) : (
          <>
            <Link to="/login">로그인</Link>
            <Link to="/register">회원가입</Link>
          </>
        )}
      </Side>
    </Bar>
  );
}
