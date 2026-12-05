import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { parseShelfCode } from "../utils/spine";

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
const CodeForm = styled.form`
  display: flex;
  align-items: baseline;
  gap: 6px;
  input {
    width: 9.5em;
    padding: 2px 0;
    border: 0;
    border-bottom: 1.5px solid var(--ink);
    border-radius: 0;
    background: transparent;
    font-size: 14px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  input::placeholder {
    letter-spacing: 0;
    text-transform: none;
    color: #a09d96;
  }
  input:focus {
    outline: none;
    border-bottom-width: 2.5px;
  }
  button {
    padding: 0;
    border: 0;
    background: none;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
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
  const [code, setCode] = useState("");

  const openShelf = (event) => {
    event.preventDefault();
    const parsed = parseShelfCode(code);
    if (!parsed) {
      toast.error("책장 코드는 8자입니다. 다시 확인해 주세요.");
      return;
    }
    setCode("");
    navigate(`/shelf/${parsed}`);
  };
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
        <CodeForm onSubmit={openShelf} aria-label="책장 코드로 책장 열기">
          <label className="sr-only" htmlFor="shelf-code">
            책장 코드
          </label>
          <input
            id="shelf-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="책장 코드 입력"
            autoComplete="off"
            spellCheck="false"
            maxLength={12}
          />
          <button type="submit">열기</button>
        </CodeForm>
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
