import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, shelfAPI } from "../services/api";
import ShelfRow from "../components/shelf/ShelfRow";
import ShelfSearchBox from "../components/ShelfSearchBox";
import { useSmallShelfSize } from "../utils/useShelfScale";
import { Baseline, ErrorText, Fill, Head, Muted, Notice, Screen, Stats } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 책장 찾기(/shelves?q=닉네임): 닉네임의 일부로 책장을 찾아, 팔로우한 책장 화면처럼 책장마다 작은 선반 한 줄씩 보여 줍니다.
// 줄을 누르면 그 책장으로 갑니다. 비회원도 찾을 수 있습니다.
export default function ShelfSearchPage() {
  usePageTitle("책장 찾기");
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").trim().slice(0, 20);
  const { sessionUserId } = useAuth();
  const { height, scale } = useSmallShelfSize();
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["shelf-search", query, sessionUserId ?? "guest"],
    queryFn: () => shelfAPI.search(query),
    enabled: Boolean(query) && sessionUserId !== undefined,
    staleTime: 30_000,
    // 글자를 이어 치는 동안에는 앞의 결과를 그대로 두었다가 새 결과로 바꿉니다(화면이 깜박이지 않게).
    placeholderData: (previous) => previous,
  });
  const found = query && !isError ? (data ?? []) : [];

  return (
    <Screen>
      <Head
        label="닉네임으로"
        title="책장 찾기"
        stats={query && data && !isError ? <Stats items={[[data.length, "책장"]]} /> : null}
        actions={<ShelfSearchBox value={query} live autoFocus />}
      />
      {!query && <Notice>찾는 책장 주인의 닉네임을 적어 주세요. 일부만 적어도 됩니다.</Notice>}
      {query && isPending && <Notice role="status">책장을 찾는 중...</Notice>}
      {query && isError && (
        <Notice as="div">
          <ErrorText role="alert">{messageOf(error)}</ErrorText>
        </Notice>
      )}
      {query && data && !isError && !data.length && <Notice role="status">그 이름의 책장이 없습니다</Notice>}
      {found.length > 0 && (
        <div aria-live="polite">
          {found.map((shelf, index) => (
            <ShelfRow
              key={shelf.ownerId}
              first={index === 0}
              ownerId={shelf.ownerId}
              ownerName={shelf.ownerName}
              meta={
                [
                  `${shelf.bookCount}권`,
                  `다 읽음 ${shelf.doneCount}권`,
                  `팔로워 ${shelf.followerCount}`,
                  shelf.viewer.overlapCount > 0 && `나와 겹치는 책 ${shelf.viewer.overlapCount}권`,
                ]
                  .filter(Boolean)
                  .join(" · ")
              }
              action={
                shelf.viewer.isOwner ? <Muted $small>내 책장</Muted> : shelf.viewer.followId ? <Muted $small>팔로우 중</Muted> : null
              }
              items={shelf.items}
              scale={scale}
              height={height}
            />
          ))}
        </div>
      )}
      <Fill style={{ minHeight: 40 }} />
      <Baseline
        left={found.length ? "줄을 누르면 그 책장으로 갑니다 · 책이 많은 책장부터, 책등은 앞쪽 8권까지" : ""}
        right={<Link to="/">둘러보기 →</Link>}
      />
    </Screen>
  );
}
