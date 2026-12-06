import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { followAPI, messageOf } from "../services/api";
import theme from "../styles/theme";
import ShelfRow from "../components/shelf/ShelfRow";
import useMyShelf from "../utils/useMyShelf";
import { useSmallShelfSize } from "../utils/useShelfScale";
import { Baseline, ErrorText, Fill, Head, Muted, Notice, Screen, Stats, Strip, TextButton } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 팔로우한 책장 모아 보기: 책장마다 작은 선반 한 줄씩 세로로 쌓습니다. 줄을 누르면 그 책장으로 갑니다.
const { layout: L } = theme;

// 화면 아래에 붙어 있는 안내 줄(몇 번째 책장까지 보이는지)
const Sticky = styled.div`
  position: sticky;
  bottom: 0;
  background: var(--bg);
`;

export default function FollowingPage() {
  usePageTitle("팔로우한 책장");
  const queryClient = useQueryClient();
  const { height: shelfHeight, scale } = useSmallShelfSize();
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
                <ShelfRow
                  key={shelf.followId}
                  first={index === 0}
                  ownerId={shelf.ownerId}
                  ownerName={shelf.ownerName}
                  meta={`${shelf.items.length}권 · 다 읽음 ${done}권${overlap > 0 ? ` · 나와 겹치는 책 ${overlap}권` : ""}`}
                  action={
                    <TextButton type="button" disabled={unfollow.isPending} onClick={() => unfollow.mutate(shelf.followId)}>
                      팔로우 취소
                    </TextButton>
                  }
                  items={shelf.items}
                  scale={scale}
                  height={shelfHeight}
                />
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
