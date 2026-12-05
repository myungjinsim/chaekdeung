import React, { useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, shelfAPI } from "../services/api";
import ShelfView from "../components/ShelfView";
import { TopBooks, TopReviews } from "../components/Tops";
import { Button, Display, ErrorText, Eyebrow, Notice, Page, SectionTitle } from "../components/ui";

// 첫 화면: 다른 회원의 책장 가운데 무작위 한 개. 새로고침하거나 '다른 책장 보기'를 누르면 다른 사람의 책장이 나옵니다.
// 아래쪽에는 인기 TOP(가장 많이 꽂힌 책, 좋아요 많은 감상평)을 둡니다.

const Section = styled.section`
  margin-top: 88px;
`;
const Lead = styled.p`
  margin-top: 14px;
  max-width: 34em;
  font-size: 16px;
`;
const LAST_SHELF = "chaekdeung:last-shelf";
// 직전에 본 책장이 연달아 나오지 않도록, 본 책장(주인의 ID)을 이 탭에만 기억해 둡니다.
const lastSeen = () => {
  try {
    return sessionStorage.getItem(LAST_SHELF) ?? undefined;
  } catch {
    return undefined;
  }
};
const remember = (ownerId) => {
  try {
    sessionStorage.setItem(LAST_SHELF, ownerId);
  } catch {
    /* 저장할 수 없는 환경에서는 건너뜁니다. */
  }
};

export default function HomePage() {
  const { user, isAuthenticated, loading } = useAuth();
  const [turn, setTurn] = useState(0);
  const [exclude] = useState(lastSeen);
  const [current, setCurrent] = useState(exclude);
  const { data: shelf, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["random-shelf", turn, user?.id ?? "guest"],
    queryFn: async () => {
      const picked = await shelfAPI.random(turn === 0 ? exclude : current);
      if (picked) {
        remember(picked.ownerId);
        setCurrent(picked.ownerId);
      }
      return picked;
    },
    enabled: !loading,
    staleTime: Infinity,
    gcTime: 0,
  });

  return (
    <Page>
      {isPending || loading ? (
        <Notice role="status" style={{ paddingLeft: 0 }}>
          책장을 고르는 중...
        </Notice>
      ) : isError ? (
        <ErrorText role="alert">{messageOf(error)}</ErrorText>
      ) : shelf ? (
        <ShelfView
          shelf={shelf}
          eyebrow="오늘 만난 책장"
          onChanged={refetch}
          actions={
            <>
              <Button type="button" disabled={isFetching} onClick={() => setTurn((value) => value + 1)}>
                다른 책장 보기
              </Button>
              <Link to={`/shelf/${shelf.ownerId}`}>이 책장 주소로 가기</Link>
            </>
          }
        />
      ) : (
        <>
          <Eyebrow>책등</Eyebrow>
          <Display>읽은 책에는 색이 들어옵니다</Display>
          <Lead>아직 둘러볼 책장이 없습니다. 첫 책장의 주인이 되어 보세요.</Lead>
        </>
      )}

      {!isAuthenticated && !loading && (
        <Lead style={{ marginTop: 40 }}>
          책등은 책장 모양으로 남기는 독서 기록입니다. 안 읽은 책은 무채색으로, 다 읽은 책은 색으로 꽂힙니다.{" "}
          <Link to="/register">내 책장 만들기</Link>
        </Lead>
      )}

      <Section aria-labelledby="top-books">
        <SectionTitle id="top-books">가장 많이 꽂힌 책</SectionTitle>
        <TopBooks limit={14} />
      </Section>
      <Section aria-labelledby="top-reviews" style={{ maxWidth: 900 }}>
        <SectionTitle id="top-reviews" style={{ marginBottom: 16 }}>
          좋아요 많은 감상평
        </SectionTitle>
        <TopReviews limit={5} />
      </Section>
    </Page>
  );
}
