import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { bookAPI, messageOf, reviewAPI } from "../services/api";
import theme from "../styles/theme";
import { authorName } from "../utils/spine";
import { ErrorText, Muted, Quote, Stack } from "./ui";

// 인기 TOP. 카드 없이: 순위는 바탕체 숫자 + 제목 목록, 감상평은 인용문 모양.
const { size } = theme;

const RankRow = styled.li`
  display: flex;
  align-items: baseline;
  gap: 18px;
  padding: 12px 0;
  border-bottom: 1px solid var(--hairline);
  font-variant-numeric: tabular-nums;
  b {
    flex: none;
    width: 34px;
    font-family: var(--font-title);
    font-weight: 400;
    font-size: 26px;
    line-height: 1;
  }
  a {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: ${size.body}px;
    font-weight: 700;
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  span {
    white-space: nowrap;
  }
  span:first-of-type {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

export function TopBooks({ limit = 5 }) {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["popular-books", limit],
    queryFn: () => bookAPI.popular(limit),
  });
  if (isPending) return <Muted role="status">가져오는 중...</Muted>;
  if (isError) return <ErrorText role="alert">{messageOf(error)}</ErrorText>;
  if (!data.length) return <Muted>아직 꽂힌 책이 없습니다.</Muted>;
  return (
    <ol aria-label="많이 꽂힌 책 순위">
      {data.map((book, index) => (
        <RankRow key={book.id}>
          <b aria-label={`${index + 1}위`}>{index + 1}</b>
          <Link to={`/book/${book.id}`}>{book.title}</Link>
          <Muted>{authorName(book.author)}</Muted>
          <Muted>{book.shelfCount}명의 책장</Muted>
        </RankRow>
      ))}
    </ol>
  );
}

export function TopReviews({ limit = 3 }) {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["popular-reviews", limit],
    queryFn: () => reviewAPI.popular(limit),
  });
  if (isPending) return <Muted role="status">가져오는 중...</Muted>;
  if (isError) return <ErrorText role="alert">{messageOf(error)}</ErrorText>;
  if (!data.length) return <Muted>아직 좋아요를 받은 감상평이 없습니다.</Muted>;
  return (
    <Stack $gap={28}>
      {data.map((review) => (
        <figure key={review.id}>
          <Quote style={{ display: "-webkit-box", WebkitLineClamp: 5, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {review.body}
          </Quote>
          <figcaption style={{ marginTop: 10, paddingLeft: 16 }}>
            <Muted $small>
              {review.authorName} ·{" "}
              <Link to={`/book/${review.bookId}`} style={{ color: "var(--ink)" }}>
                {review.book?.title ?? "책 보기"}
              </Link>{" "}
              · 좋아요 {review.likeCount}
            </Muted>
          </figcaption>
        </figure>
      ))}
    </Stack>
  );
}
