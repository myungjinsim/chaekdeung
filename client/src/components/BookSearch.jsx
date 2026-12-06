import React, { useState } from "react";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { bookAPI, messageOf } from "../services/api";
import theme from "../styles/theme";
import { Actions, ErrorText, Input, Muted, TextButton } from "./ui";

// 예스24 책 검색. 화면은 예스24를 직접 부르지 않고 우리 서버(/api/books/search)에만 요청합니다.
// 결과마다 renderAction(item)으로 버튼을 붙입니다(읽을 책으로, 다 읽은 책으로, 고르기 등).
const { size } = theme;

// 검색 칸과 '검색' 글자 버튼이 밑줄 하나를 함께 씁니다.
const Form = styled.form`
  display: flex;
  align-items: baseline;
  gap: 16px;
  border-bottom: 1px solid var(--ink);
  input {
    border-bottom: 0;
    box-shadow: none !important;
  }
`;
const Result = styled.li`
  display: flex;
  gap: 14px;
  padding: 12px 0;
  strong {
    display: block;
    font-size: 16px;
    line-height: 1.4;
  }
`;
const Thumb = styled.div`
  flex: none;
  width: 44px;
  img {
    display: block;
    object-fit: cover;
    background: var(--plate);
  }
`;

// 책의 작은 그림: 책등 사진이 있으면 책등으로, 없으면(대체 그림이 오면) 표지로 보여 줍니다.
export function SpineThumb({ item }) {
  const [shape, setShape] = useState("unknown"); // unknown → spine | cover
  if (shape === "cover") return <img src={item.thumbnailUrl} alt={`${item.title} 표지`} width={44} height={64} loading="lazy" />;
  return (
    <img
      src={item.spineUrl}
      alt={`${item.title} 책등`}
      width={22}
      height={96}
      loading="lazy"
      style={{ visibility: shape === "spine" ? "visible" : "hidden" }}
      onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        setShape(naturalHeight / naturalWidth >= 2.5 ? "spine" : "cover");
      }}
      onError={() => setShape("cover")}
    />
  );
}

export default function BookSearch({
  renderAction,
  label = "책 제목이나 저자",
  inputId = "book-search",
  initialQuery = "",
}) {
  const [draft, setDraft] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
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
  const found = !isError && data?.length > 0;

  return (
    <div>
      <Form onSubmit={submit} role="search">
        <label className="sr-only" htmlFor={inputId}>
          {label}
        </label>
        <Input
          $large
          id={inputId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={label}
          maxLength={60}
          autoComplete="off"
          autoFocus
        />
        <TextButton type="submit" $ink disabled={!draft.trim() || isFetching} style={{ fontWeight: 700 }}>
          {isFetching ? "검색 중" : "검색"}
        </TextButton>
      </Form>
      <div aria-live="polite" style={{ margin: "16px 0 8px" }}>
        {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
        {!isError && !isFetching && query && data?.length === 0 && (
          <Muted>"{query}"로 찾은 책이 없습니다. 제목을 줄이거나 저자 이름으로 다시 검색해 보세요.</Muted>
        )}
        {found && <Muted $small>검색 결과 {data.length}권</Muted>}
        {!query && <Muted $small>검색에 나오는 책만 꽂을 수 있습니다. 책 정보는 예스24에서 가져옵니다.</Muted>}
      </div>
      {found && (
        <ul aria-label="검색 결과">
          {data.map((item) => (
            <Result key={item.goodsNo}>
              <Thumb>
                <SpineThumb item={item} />
              </Thumb>
              <div style={{ minWidth: 0 }}>
                <strong>{item.title}</strong>
                <Muted $small>{[item.author, item.publisher, item.publishedOn?.slice(0, 4)].filter(Boolean).join(" · ")}</Muted>
                <Actions style={{ marginTop: 8, fontSize: size.small }}>{renderAction(item)}</Actions>
              </div>
            </Result>
          ))}
        </ul>
      )}
    </div>
  );
}
