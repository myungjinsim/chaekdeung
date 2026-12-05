import React, { useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, shelfAPI } from "../services/api";
import ShelfView from "../components/ShelfView";
import { TopBooks, TopReviews } from "../components/Tops";
import { Baseline, ErrorText, Fill, Head, Label, Muted, Notice, Screen, TextButton, mobile } from "../components/ui";

// 첫 화면: 다른 회원의 책장 하나가 화면을 채웁니다. 새로고침하거나 '다른 책장 →'을 누르면 다른 사람의 책장이 나옵니다.
// 화면을 내리면 인기 TOP(많이 꽂힌 책 순위, 좋아요 많은 감상평)이 나옵니다.

const Below = styled.section`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 48px 96px;
  padding: 72px var(--side) 96px;
  ${mobile} {
    grid-template-columns: minmax(0, 1fr);
    padding-top: 40px;
  }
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
  const toTops = (
    <TextButton as="a" href="#tops" onClick={(event) => {
      event.preventDefault();
      document.getElementById("tops")?.scrollIntoView({ behavior: "smooth" });
    }}>
      아래로: 많이 꽂힌 책 · 좋아요 많은 감상평 ↓
    </TextButton>
  );

  return (
    <>
      <Screen>
        {isPending || loading ? (
          <>
            <Notice role="status">책장을 고르는 중...</Notice>
            <Fill />
            <Baseline right={toTops} />
          </>
        ) : isError ? (
          <>
            <Notice as="div">
              <ErrorText role="alert">{messageOf(error)}</ErrorText>
            </Notice>
            <Fill />
            <Baseline right={toTops} />
          </>
        ) : shelf ? (
          <ShelfView
            shelf={shelf}
            variant="home"
            onChanged={refetch}
            onNext={() => setTurn((value) => value + 1)}
            nextBusy={isFetching}
            rightNote={toTops}
          />
        ) : (
          <>
            <Head label="책등" title="서가를 거닐다 끌리는 책을 뽑아 보세요" />
            <Notice>아직 둘러볼 책장이 없습니다. 첫 책장의 주인이 되어 보세요.</Notice>
            <Fill />
            <Baseline left={<Link to="/register">내 책장 만들기 →</Link>} right={toTops} />
          </>
        )}
      </Screen>

      <Below id="tops" aria-label="인기">
        <div>
          <Label style={{ marginBottom: 14 }}>지금 많이 꽂힌 책</Label>
          <TopBooks limit={7} />
          <p style={{ marginTop: 16 }}>
            <TextButton as={Link} to="/popular">
              더 보기 →
            </TextButton>
          </p>
        </div>
        <div>
          <Label style={{ marginBottom: 20 }}>좋아요 많은 감상평</Label>
          <TopReviews limit={3} />
        </div>
        {!isAuthenticated && !loading && (
          <p style={{ gridColumn: "1 / -1" }}>
            <Muted>
              책등은 말 대신 책장으로 취향을 나누는 독서 기록입니다. 안 읽은 책은 무채색으로, 다 읽은 책은 실제 책등으로
              꽂힙니다.{" "}
              <TextButton as={Link} to="/register" $ink>
                내 책장 만들기 →
              </TextButton>
            </Muted>
          </p>
        )}
      </Below>
    </>
  );
}
