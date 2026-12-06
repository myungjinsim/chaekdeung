import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, shelfAPI } from "../services/api";
import ShelfSearchBox from "../components/ShelfSearchBox";
import ShelfView from "../components/ShelfView";
import { ShelfWaiting } from "../components/shelf/ShelfSkeleton";
import { TopBooks, TopReviews } from "../components/Tops";
import { Baseline, ErrorText, Fill, Head, Label, Muted, Notice, Screen, TextButton, mobile } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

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

// 미리 받아 둔 다음 책장의 책등 사진을 브라우저가 먼저 받아 두게 합니다(화면에 먼저 보일 앞쪽 몇 권만).
const WARM_SPINES = 16;
function warmSpines(shelf) {
  if (!shelf || navigator.connection?.saveData) return;
  for (const item of shelf.items.slice(0, WARM_SPINES)) if (item.book.hasSpine) new Image().src = item.book.spineUrl;
}

export default function HomePage() {
  usePageTitle();
  const { isAuthenticated, loading, sessionUserId } = useAuth();
  const queryClient = useQueryClient();
  // 누가 보는지는 브라우저의 세션만 읽으면 알 수 있습니다. 서버의 프로필 확인(loading)을 기다리지 않고 책장부터 받습니다.
  const sessionChecked = sessionUserId !== undefined;
  const viewer = sessionUserId ?? "guest";
  const [turn, setTurn] = useState(0);
  // 방금 본 책장(주인의 ID). 같은 책장이 연달아 나오지 않게 다음 책장을 고를 때 뺍니다.
  const seen = useRef(lastSeen());
  // 미리 받아 둔 다음 책장: { after: 어느 책장 다음인지, viewer: 누가 볼 것인지, promise }
  const upcoming = useRef(null);
  const queryKey = ["random-shelf", turn, viewer];
  const { data: shelf, isPending, isError, error, isFetching, isPlaceholderData } = useQuery({
    queryKey,
    queryFn: async () => {
      const after = seen.current;
      const ready = upcoming.current;
      upcoming.current = null;
      const prepared = ready && ready.after === after && ready.viewer === viewer ? await ready.promise : null;
      const picked = prepared ?? (await shelfAPI.random(after));
      if (picked) {
        remember(picked.ownerId);
        seen.current = picked.ownerId;
      }
      return picked;
    },
    enabled: sessionChecked,
    staleTime: Infinity,
    gcTime: 0,
    // '다른 책장 →'을 눌렀는데 다음 책장이 아직이면, 올 때까지 지금 책장을 그대로 둡니다(보는 사람이 바뀌면 비웁니다).
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === viewer ? previous : undefined),
  });
  // 지금 책장이 뜨면 다음 책장 하나를 미리 받아 둡니다. '다른 책장 →'을 누르면 기다리지 않고 바뀝니다.
  const shownOwnerId = shelf && !isPlaceholderData ? shelf.ownerId : null;
  useEffect(() => {
    if (!shownOwnerId) return;
    if (upcoming.current?.after === shownOwnerId && upcoming.current.viewer === viewer) return;
    const promise = shelfAPI
      .random(shownOwnerId)
      .then((next) => {
        warmSpines(next);
        return next;
      })
      .catch(() => null);
    upcoming.current = { after: shownOwnerId, viewer, promise };
  }, [shownOwnerId, viewer]);
  // 팔로우하거나 책을 추천한 뒤에는 "같은 책장"을 다시 받아 바뀐 내용만 고칩니다(다른 책장으로 넘어가지 않도록).
  const reload = async () => {
    if (!shelf) return;
    try {
      queryClient.setQueryData(queryKey, await shelfAPI.byOwner(shelf.ownerId));
    } catch {
      /* 다시 받지 못하면 지금 보이는 내용을 그대로 둡니다. */
    }
  };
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
        {isPending ? (
          <ShelfWaiting headLabel="지금 보는 책장" label="책장을 고르는 중" right={toTops} />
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
            onChanged={reload}
            onNext={() => setTurn((value) => value + 1)}
            nextBusy={isFetching}
            rightNote={toTops}
            tools={<ShelfSearchBox />}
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
          <Label as="h2" style={{ marginBottom: 14 }}>지금 많이 꽂힌 책</Label>
          <TopBooks limit={7} />
          <p style={{ marginTop: 16 }}>
            <TextButton as={Link} to="/popular">
              더 보기 →
            </TextButton>
          </p>
        </div>
        <div>
          <Label as="h2" style={{ marginBottom: 20 }}>좋아요 많은 감상평</Label>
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
