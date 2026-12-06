import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, quoteAPI } from "../services/api";
import theme from "../styles/theme";
import { authorName } from "../utils/spine";
import { Baseline, ErrorText, Fill, Head, Muted, Notice, Quote, Screen, Stats, Tab, Tabs, TextButton, mobile } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 모은 문장: 회원 한 명이 책에서 옮겨 적은 문장을 한 화면에 모아 봅니다(누구나 읽음).
//   /shelf/<회원 ID>/quotes : 그 회원이 모은 문장
//   /my/quotes              : 내가 모은 문장(mine)
// 책 제목 탭으로 걸러 보고, 문장을 누르면 그 책 상세로 갑니다.
const { quote: Q } = theme;
const TABS_AT_FIRST = 6; // 책이 많으면 이만큼만 먼저 보여 주고 '더 보기'로 펼칩니다.

const List = styled.ul`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 56px 96px;
  align-items: start;
  padding: 44px var(--side) 56px;
  ${mobile} {
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
    padding-top: 28px;
  }
  a {
    display: block;
  }
  blockquote {
    margin-bottom: 14px;
    font-size: ${Q.page.size}px;
    line-height: ${Q.page.line}px;
  }
  a:hover blockquote {
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 6px;
  }
  ${mobile} {
    blockquote {
      font-size: ${Q.mine.size + 2}px;
      line-height: ${Q.mine.line + 2}px;
    }
  }
`;

export default function QuotesPage({ mine = false }) {
  const params = useParams();
  const { user } = useAuth();
  const userId = mine ? user?.id : params.userId;
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["user-quotes", userId],
    queryFn: () => quoteAPI.byUser(userId),
    enabled: Boolean(userId),
    retry: false,
  });
  usePageTitle(mine ? "모은 문장" : data?.owner?.name ? `${data.owner.name}의 모은 문장` : "");
  const [bookId, setBookId] = useState(null); // 고른 책(없으면 전체)
  const [allTabs, setAllTabs] = useState(false);
  const quotes = useMemo(() => data?.quotes ?? [], [data]);
  // 책마다 몇 개인지(많이 모은 책부터)
  const books = useMemo(() => {
    const byBook = new Map();
    for (const quote of quotes) {
      const entry = byBook.get(quote.bookId) ?? { id: quote.bookId, title: quote.book?.title ?? "책", count: 0 };
      entry.count += 1;
      byBook.set(quote.bookId, entry);
    }
    return [...byBook.values()].sort((first, second) => second.count - first.count || first.title.localeCompare(second.title, "ko"));
  }, [quotes]);
  const shown = bookId === null ? quotes : quotes.filter((quote) => quote.bookId === bookId);
  const isMine = mine || (user && user.id === userId);
  const back = isMine ? (
    <Link to="/my">← 내 책장</Link>
  ) : (
    <Link to={`/shelf/${userId}`}>← {data?.owner?.name ? `${data.owner.name}의 책장` : "책장"}</Link>
  );
  const tabs = allTabs ? books : books.slice(0, TABS_AT_FIRST);

  return (
    <Screen>
      <Head
        label={back}
        title="모은 문장"
        stats={data ? <Stats items={[[quotes.length, "문장"], [books.length, "권"]]} /> : null}
      >
        {books.length > 1 && (
          <Tabs role="group" aria-label="책으로 걸러 보기" style={{ marginTop: 26 }}>
            <Tab type="button" aria-pressed={bookId === null} onClick={() => setBookId(null)}>
              전체 {quotes.length}
            </Tab>
            {tabs.map((book) => (
              <Tab key={book.id} type="button" aria-pressed={bookId === book.id} onClick={() => setBookId(book.id)}>
                {book.title} {book.count}
              </Tab>
            ))}
            {books.length > TABS_AT_FIRST && !allTabs && (
              <TextButton type="button" onClick={() => setAllTabs(true)}>
                더 보기 ({books.length - TABS_AT_FIRST})
              </TextButton>
            )}
          </Tabs>
        )}
      </Head>
      {isPending && <Notice role="status">문장을 가져오는 중...</Notice>}
      {isError && (
        <Notice as="div">
          <ErrorText role="alert">{messageOf(error)}</ErrorText>
        </Notice>
      )}
      {data && quotes.length === 0 && (
        <Notice>
          {isMine
            ? "아직 모은 문장이 없습니다. 책장의 책을 열어 '문장' 탭에서 옮겨 적고 싶은 문장을 남겨 보세요."
            : "아직 모은 문장이 없는 책장입니다."}
        </Notice>
      )}
      {shown.length > 0 && (
        <List>
          {shown.map((quote) => (
            <li key={quote.id}>
              <Link to={`/book/${quote.bookId}`}>
                <Quote>{quote.body}</Quote>
                <Muted $small>
                  {[quote.book?.title, authorName(quote.book?.author), quote.page ? `${quote.page}쪽` : null].filter(Boolean).join(" · ")}
                </Muted>
              </Link>
            </li>
          ))}
        </List>
      )}
      <Fill />
      <Baseline left={shown.length ? "문장을 누르면 그 책으로 갑니다" : ""} right={quotes.length ? `${shown.length}개` : ""} />
    </Screen>
  );
}
