import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { bookAPI, messageOf } from "../services/api";
import {
  Actions,
  Baseline,
  Button,
  ErrorText,
  Fill,
  Head,
  Input,
  Muted,
  Pad,
  Row,
  RowMain,
  Rows,
  Screen,
  Tab,
  Tabs,
  TextButton,
} from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 책 찾기: 누군가의 책장에 꽂힌 적이 있는 공용 책 목록. 제목·저자로 찾고 정렬할 수 있습니다.
const PAGE = 40;

export default function BooksPage() {
  usePageTitle("책 찾기");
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
    <Screen>
      <Head label="모두의 책" title="책 찾기">
        <Tabs role="group" aria-label="정렬" style={{ marginTop: 26 }}>
          <Tab type="button" aria-pressed={sort === "recent"} onClick={() => setSort("recent")}>
            최근에 들어온 순
          </Tab>
          <Tab type="button" aria-pressed={sort === "title"} onClick={() => setSort("title")}>
            제목 순
          </Tab>
        </Tabs>
      </Head>
      <Pad style={{ paddingTop: 36, paddingBottom: 56, maxWidth: 1080 }}>
        <Actions
          as="form"
          role="search"
          style={{ maxWidth: 520, flexWrap: "nowrap", alignItems: "flex-end", gap: 20, marginBottom: 20 }}
          onSubmit={(event) => {
            event.preventDefault();
            setQ(draft.replace(/\s+/g, " ").trim());
          }}
        >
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
          <Button type="submit" $primary>
            찾기
          </Button>
        </Actions>
        {isPending && <Muted role="status">책을 가져오는 중...</Muted>}
        {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
        {data && (
          <Muted $small>
            {q ? `"${q}"(으)로 찾은 책 ` : "모두 "}
            {total}권
            {q && (
              <>
                {" · "}
                <TextButton
                  type="button"
                  style={{ fontSize: "inherit" }}
                  onClick={() => {
                    setDraft("");
                    setQ("");
                  }}
                >
                  전체 보기
                </TextButton>
              </>
            )}
          </Muted>
        )}
        {data && !books.length && (
          <p style={{ marginTop: 12 }}>
            <Muted>
              맞는 책이 없습니다. 여기에는 누군가 책장에 꽂은 책만 모입니다. 내 책장에서 책을 찾아 꽂으면 이 목록에도
              들어옵니다.
            </Muted>
          </p>
        )}
        <Rows as="ol" aria-label="책 목록" style={{ marginTop: 8 }}>
          {books.map((book) => (
            <Row key={book.id}>
              <i style={{ flex: "none", width: 10, height: 34, background: book.color }} />
              <RowMain>
                <strong>
                  <Link to={`/book/${book.id}`}>{book.title}</Link>
                </strong>
                <span>{[book.author, book.publisher].filter(Boolean).join(" · ")}</span>
              </RowMain>
              <Muted $small style={{ whiteSpace: "nowrap" }}>
                {book.shelfCount}명의 책장 · 감상평 {book.reviewCount}
              </Muted>
            </Row>
          ))}
        </Rows>
        {hasNextPage && (
          <p style={{ marginTop: 24 }}>
            <Button type="button" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
              {isFetchingNextPage ? "가져오는 중..." : "더 보기"}
            </Button>
          </p>
        )}
      </Pad>
      <Fill />
      <Baseline left="회원들이 책장에 꽂은 책 안에서 찾습니다. 새 책은 내 책장의 「책 꽂기」에서 검색해 꽂을 수 있어요" />
    </Screen>
  );
}
