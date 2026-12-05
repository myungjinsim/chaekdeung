import React, { useState } from "react";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { bookAPI, messageOf } from "../services/api";
import { Button, ErrorText, Input } from "./ui";

// 예스24 책 검색. 화면은 예스24를 직접 부르지 않고 우리 서버(/api/books/search)에만 요청합니다.
// 결과마다 renderAction(item)으로 버튼을 붙입니다(책장에 꽂기, 추천하기 등).

const Form = styled.form`
  display: flex;
  align-items: flex-end;
  gap: 12px;
  max-width: 620px;
`;
const List = styled.ol`
  list-style: none;
  margin: 18px 0 0;
  padding: 0;
  border-top: 1.5px solid var(--ink);
  max-width: 860px;
`;
const Item = styled.li`
  display: grid;
  grid-template-columns: 44px 1fr auto;
  align-items: center;
  gap: 14px;
  padding: 10px 0;
  border-bottom: 1px solid var(--hair);
  img {
    width: 44px;
    height: 62px;
    object-fit: cover;
    background: var(--paper-deep);
    display: block;
  }
  strong {
    display: block;
    font-family: var(--serif);
    font-size: 15.5px;
    line-height: 1.35;
  }
  span {
    color: var(--muted);
    font-size: 13px;
  }
`;
const Hint = styled.p`
  margin-top: 14px;
  color: var(--muted);
  font-size: 13.5px;
`;

export default function BookSearch({ renderAction, label = "책 제목이나 저자", inputId = "book-search" }) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const { data, isFetching, isError, error } = useQuery({
    queryKey: ["yes24-search", query],
    queryFn: () => bookAPI.search(query),
    enabled: query.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const submit = (event) => {
    event.preventDefault();
    setQuery(draft.replace(/\s+/g, " ").trim());
  };

  return (
    <div>
      <Form onSubmit={submit} role="search">
        <div style={{ flex: 1 }}>
          <label className="sr-only" htmlFor={inputId}>
            {label}
          </label>
          <Input
            id={inputId}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={label}
            maxLength={60}
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={!draft.trim() || isFetching}>
          {isFetching ? "찾는 중..." : "찾기"}
        </Button>
      </Form>
      <div aria-live="polite">
        {isError && <ErrorText style={{ marginTop: 14 }}>{messageOf(error)}</ErrorText>}
        {!isError && !isFetching && query && data?.length === 0 && (
          <Hint>"{query}"로 찾은 책이 없습니다. 제목을 줄이거나 저자 이름으로 다시 찾아 보세요.</Hint>
        )}
      </div>
      {!isError && data?.length > 0 && (
        <List aria-label="검색 결과">
          {data.map((item) => (
            <Item key={item.goodsNo}>
              <img src={item.thumbnailUrl} alt="" loading="lazy" />
              <div>
                <strong>{item.title}</strong>
                <span>{[item.author, item.publisher, item.publishedOn].filter(Boolean).join(" · ")}</span>
              </div>
              {renderAction(item)}
            </Item>
          ))}
        </List>
      )}
      {!query && <Hint>책 정보는 예스24에서 가져옵니다.</Hint>}
    </div>
  );
}
