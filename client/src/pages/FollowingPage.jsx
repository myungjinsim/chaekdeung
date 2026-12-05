import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { followAPI, messageOf } from "../services/api";
import theme from "../styles/theme";
import SmallShelf from "../components/shelf/SmallShelf";
import useMyShelf from "../utils/useMyShelf";
import { useViewportHeight } from "../utils/useShelfScale";
import { Baseline, ErrorText, Fill, Head, Muted, Notice, Screen, Stats, Strip, TextButton } from "../components/ui";

// 팔로우한 책장 모아 보기: 책장마다 작은 선반 한 줄씩 세로로 쌓습니다. 줄을 누르면 그 책장으로 갑니다.
const { shelf: S, size, layout: L } = theme;

const ShelfHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 0 var(--side);
  h2 {
    font-family: var(--font-title);
    font-weight: 400;
    font-size: ${size.subhead + 4}px;
    line-height: 1.3;
  }
`;
// 화면 아래에 붙어 있는 안내 줄(몇 번째 책장까지 보이는지)
const Sticky = styled.div`
  position: sticky;
  bottom: 0;
  background: var(--bg);
`;

export default function FollowingPage() {
  const queryClient = useQueryClient();
  // 한 화면에 책장 두 줄이 들어오도록 작은 선반의 높이를 화면 높이에서 정합니다.
  const viewport = useViewportHeight();
  const shelfHeight = Math.min(Math.max(Math.floor((viewport - 438) / 2), 150), Math.round(S.maxMm * S.pxPerMm * S.smallScale) + 8);
  const scale = (shelfHeight - 8) / S.maxMm;
  const { ownedBookIds } = useMyShelf();
  const { data = [], isPending, isError, error } = useQuery({ queryKey: ["follows"], queryFn: followAPI.list });
  const unfollow = useMutation({
    mutationFn: (followId) => followAPI.unfollow(followId),
    onSuccess: () => {
      toast.success("팔로우를 취소했습니다.");
      queryClient.invalidateQueries({ queryKey: ["follows"] });
    },
    onError: (failure) => toast.error(messageOf(failure)),
  });

  // 지금까지 화면에 다 들어온 책장의 수("2 / 3")
  const listRef = useRef(null);
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    const update = () => {
      const rows = listRef.current?.children ?? [];
      const limit = window.innerHeight - L.strip + 2;
      setSeen([...rows].filter((row) => row.getBoundingClientRect().bottom <= limit).length);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [data.length, scale]);

  return (
    <Screen>
      <Head label="모아 보기" title="팔로우한 책장" stats={<Stats items={[[data.length, "책장"]]} />} />
      {isPending && <Notice role="status">팔로우한 책장을 가져오는 중...</Notice>}
      {isError && (
        <Notice as="div">
          <ErrorText role="alert">{messageOf(error)}</ErrorText>
        </Notice>
      )}
      {!isPending && !isError && !data.length && (
        <>
          <Notice>아직 팔로우한 책장이 없습니다. 첫 화면에서 마음에 드는 책장을 팔로우해 보세요.</Notice>
          <Fill />
          <Baseline right={<Link to="/">책장 둘러보기 →</Link>} />
        </>
      )}
      {data.length > 0 && (
        <>
          <div ref={listRef}>
            {data.map((shelf, index) => {
              const done = shelf.items.filter((item) => item.status === "done").length;
              const overlap = ownedBookIds ? shelf.items.filter((item) => ownedBookIds.has(item.book.id)).length : 0;
              return (
                <section key={shelf.followId} aria-label={`${shelf.ownerName}의 책장`} style={{ paddingTop: index ? 42 : 18 }}>
                  <ShelfHead>
                    <h2>
                      <Link to={`/shelf/${shelf.ownerId}`}>{shelf.ownerName}의 책장</Link>
                    </h2>
                    <TextButton type="button" disabled={unfollow.isPending} onClick={() => unfollow.mutate(shelf.followId)}>
                      팔로우 취소
                    </TextButton>
                  </ShelfHead>
                  <Muted $small style={{ display: "block", padding: "4px var(--side) 10px" }}>
                    {shelf.items.length}권 · 다 읽음 {done}권{overlap > 0 && ` · 나와 겹치는 책 ${overlap}권`}
                  </Muted>
                  <SmallShelf
                    items={shelf.items}
                    to={`/shelf/${shelf.ownerId}`}
                    label={`${shelf.ownerName}의 책장`}
                    pxPerMm={scale}
                    height={shelfHeight}
                  />
                </section>
              );
            })}
          </div>
          <Fill />
          <Sticky>
            <Strip left="줄을 누르면 그 책장으로 갑니다" right={`${Math.max(seen, 1)} / ${data.length}${seen < data.length ? " ↓" : ""}`} />
          </Sticky>
        </>
      )}
    </Screen>
  );
}
