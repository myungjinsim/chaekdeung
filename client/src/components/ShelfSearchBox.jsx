import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../styles/theme";
import { Input, mobile } from "./ui";

// 책장 찾기 칸(밑줄 한 줄). 책장 주인의 닉네임을 적고 Enter를 누르거나 잠깐 멈추면 결과 화면(/shelves?q=)으로 갑니다.
//   value : 지금 주소에 있는 검색어(결과 화면에서 넘겨줍니다)
//   live  : 결과 화면에서 쓰는 칸. 글자를 칠 때마다 주소의 검색어만 바꿉니다(뒤로 가기에 쌓이지 않게).
const { motion: M, size } = theme;
const MAX_LENGTH = 20;

const Box = styled(Input)`
  width: 200px;
  padding: 7px 0 8px;
  font-size: ${size.text}px;
  ${mobile} {
    width: 100%;
  }
`;
const Form = styled.form`
  ${mobile} {
    flex: 1 0 100%;
  }
`;

export default function ShelfSearchBox({ value = "", live = false, autoFocus = false }) {
  const navigate = useNavigate();
  const [text, setText] = useState(value);
  const input = useRef(null);
  const composing = useRef(false);

  const go = (raw) => {
    const query = raw.trim();
    if (query === value) return;
    if (!query) {
      if (live) navigate("/shelves", { replace: true });
      return;
    }
    navigate(`/shelves?q=${encodeURIComponent(query)}`, { replace: live });
  };
  // 주소의 검색어가 다른 이유로 바뀌면(뒤로 가기 등) 칸의 글자도 맞춥니다.
  useEffect(() => {
    setText((current) => (current.trim() === value ? current : value));
  }, [value]);
  // 잠깐 멈추면 찾습니다. 다른 화면에서는 한글을 조합하는 중에 화면이 바뀌면 글자가 깨지므로,
  // 조합이 끝났을 때만 넘어갑니다(그 전에는 Enter).
  useEffect(() => {
    const timer = setTimeout(() => {
      if (live || !composing.current) go(text);
    }, M.searchDelay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 글자가 바뀔 때만 다시 잽니다.
  }, [text]);
  // 결과 화면으로 넘어온 직후에는 이어서 칠 수 있게 글자 끝에 커서를 둡니다.
  useEffect(() => {
    if (!autoFocus || !input.current) return;
    input.current.focus();
    input.current.setSelectionRange(input.current.value.length, input.current.value.length);
  }, [autoFocus]);

  return (
    <Form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go(text);
      }}
    >
      <Box
        ref={input}
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        value={text}
        maxLength={MAX_LENGTH}
        placeholder="책장 찾기: 닉네임"
        aria-label="책장 찾기: 닉네임"
        onChange={(event) => setText(event.target.value)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
      />
    </Form>
  );
}
