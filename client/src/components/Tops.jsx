import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { bookAPI, messageOf, reviewAPI } from "../services/api";
import Shelf from "./Shelf";
import { ErrorText } from "./ui";
import useMyShelf from "../utils/useMyShelf";

// 인기 TOP: 가장 많이 꽂힌 책(책장 모양)과 좋아요 많은 감상평(번호 목록).

const Empty = styled.p`
  color: var(--muted);
  padding: 20px 0;
`;
const List = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1.5px solid var(--ink);
`;
const Item = styled.li`
  display: grid;
  grid-template-columns: 3.2rem 1fr auto;
  gap: 8px 20px;
  align-items: start;
  padding: 18px 0;
  border-bottom: 1px solid var(--hair);
  @media (max-width: 560px) {
    grid-template-columns: 2.2rem 1fr;
  }
`;
const Rank = styled.span`
  font-family: var(--serif);
  font-size: 34px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
`;
const Quote = styled.p`
  font-family: var(--serif);
  font-size: 17px;
  line-height: 1.7;
  white-space: pre-wrap;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;
const Source = styled.p`
  margin-top: 8px;
  font-size: 13px;
  color: var(--muted);
  a {
    color: var(--ink);
  }
`;
const Likes = styled.span`
  font-size: 13px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  @media (max-width: 560px) {
    grid-column: 2;
  }
`;

export function TopBooks({ limit = 12 }) {
  const { ownedBookIds, add, addingBookId } = useMyShelf();
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["popular-books", limit],
    queryFn: () => bookAPI.popular(limit),
  });
  if (isPending) return <Empty role="status">가져오는 중...</Empty>;
  if (isError) return <ErrorText role="alert">{messageOf(error)}</ErrorText>;
  return (
    <Shelf
      mode="catalog"
      label="가장 많이 꽂힌 책"
      items={data.map((book) => ({ key: book.id, book }))}
      emptyText="아직 꽂힌 책이 없습니다."
      ownedBookIds={ownedBookIds}
      onAdd={(item) => add(item.book)}
      addingBookId={addingBookId}
    />
  );
}

export function TopReviews({ limit = 5 }) {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["popular-reviews", limit],
    queryFn: () => reviewAPI.popular(limit),
  });
  if (isPending) return <Empty role="status">가져오는 중...</Empty>;
  if (isError) return <ErrorText role="alert">{messageOf(error)}</ErrorText>;
  if (!data.length) return <Empty>아직 좋아요를 받은 감상평이 없습니다.</Empty>;
  return (
    <List>
      {data.map((review, index) => (
        <Item key={review.id}>
          <Rank aria-label={`${index + 1}위`}>{index + 1}</Rank>
          <div>
            <Quote>{review.body}</Quote>
            <Source>
              {review.authorName} · <Link to={`/book/${review.bookId}`}>{review.book?.title ?? "책 보기"}</Link>
            </Source>
          </div>
          <Likes>좋아요 {review.likeCount}</Likes>
        </Item>
      ))}
    </List>
  );
}
