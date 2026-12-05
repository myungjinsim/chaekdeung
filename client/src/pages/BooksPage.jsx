import React, { useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useInfiniteQuery } from "@tanstack/react-query";
import { bookAPI, messageOf } from "../services/api";
import { Button, Display, ErrorText, Eyebrow, Input, Notice, Page, Tab, Tabs } from "../components/ui";
import { inkOn } from "../utils/spine";

// 책 둘러보기: 누군가의 책장에 꽂힌 적이 있는 공용 책 목록. 제목·저자로 찾고 정렬할 수 있습니다.

const Tools = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px 28px;
  margin: 26px 0 8px;
  max-width: 900px;
`;
const List = styled.ol`
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  border-top: 1.5px solid var(--ink);
`;
const Row = styled.li`
  border-bottom: 1px solid var(--hair);
  a {
    display: grid;
    grid-template-columns: 14px minmax(0, 2.2fr) minmax(0, 1.6fr) minmax(0, 1fr) auto;
    gap: 6px 18px;
    align-items: center;
    padding: 12px 0;
    text-decoration: none;
  }
  a:hover strong {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  strong {
    font-family: var(--serif);
    font-weight: 400;
    font-size: 17px;
    line-height: 1.35;
  }
  span {
    font-size: 13.5px;
    color: var(--muted);
  }
  span.count {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  @media (max-width: 720px) {
    a {
      grid-template-columns: 14px 1fr auto;
    }
    span.publisher {
      display: none;
    }
    span.author {
      grid-column: 2;
      grid-row: 2;
    }
  }
`;
// 책의 대표색을 작은 책등 조각으로 보여 줍니다.
const Chip = styled.i`
  width: 14px;
  height: 40px;
  display: block;
`;
const PAGE = 40;

export default function BooksPage() {
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const { data, isPending, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["books", q, sort],
    queryFn: ({ pageParam }) => bookAPI.list({ q: q || undefined, sort, limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });
  const books = data?.pages.flatMap((page) => page.items) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <Page>
      <Eyebrow>모두의 책</Eyebrow>
      <Display>책 둘러보기</Display>
      <p style={{ marginTop: 12, color: "var(--muted)", fontSize: 14.5 }}>
        회원들이 책장에 꽂은 책 안에서 찾습니다. 새 책은 내 책장의 「책 꽂기」에서 검색해 꽂을 수 있어요.
      </p>
      <Tools
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQ(draft.replace(/\s+/g, " ").trim());
        }}
      >
        <div style={{ flex: "1 1 260px" }}>
          <label className="sr-only" htmlFor="books-filter">
            제목이나 저자로 찾기
          </label>
          <Input
            id="books-filter"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="제목이나 저자로 찾기"
            maxLength={60}
          />
        </div>
        <Button type="submit">찾기</Button>
        <Tabs role="group" aria-label="정렬">
          <Tab type="button" aria-pressed={sort === "recent"} onClick={() => setSort("recent")}>
            최근에 들어온 순
          </Tab>
          <Tab type="button" aria-pressed={sort === "title"} onClick={() => setSort("title")}>
            제목 순
          </Tab>
        </Tabs>
      </Tools>
      {isPending && <Notice role="status" style={{ paddingLeft: 0 }}>책을 가져오는 중...</Notice>}
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {data && (
        <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
          {q ? `"${q}"(으)로 찾은 책 ` : "모두 "}
          {total}권
          {q && (
            <>
              {" · "}
              <button
                type="button"
                onClick={() => {
                  setDraft("");
                  setQ("");
                }}
                style={{ border: 0, background: "none", padding: 0, textDecoration: "underline" }}
              >
                전체 보기
              </button>
            </>
          )}
        </p>
      )}
      {data && !books.length && (
        <p style={{ marginTop: 20, color: "var(--muted)" }}>
          맞는 책이 없습니다. 여기에는 누군가 책장에 꽂은 책만 모입니다. 내 책장에서 책을 찾아 꽂으면 이 목록에도
          들어옵니다.
        </p>
      )}
      {books.length > 0 && (
        <List>
          {books.map((book) => (
            <Row key={book.id}>
              <Link to={`/book/${book.id}`}>
                <Chip style={{ background: book.color, outline: inkOn(book.color) === "#151515" ? "1px solid var(--hair)" : "none" }} />
                <strong>{book.title}</strong>
                <span className="author">{book.author}</span>
                <span className="publisher">{book.publisher}</span>
                <span className="count">
                  {book.shelfCount}명 · 감상평 {book.reviewCount}
                </span>
              </Link>
            </Row>
          ))}
        </List>
      )}
      {hasNextPage && (
        <p style={{ marginTop: 24 }}>
          <Button type="button" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
            {isFetchingNextPage ? "가져오는 중..." : "더 보기"}
          </Button>
        </p>
      )}
    </Page>
  );
}
