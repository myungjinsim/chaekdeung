import React, { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { followAPI, messageOf, recommendationAPI } from "../services/api";
import Shelf from "./shelf/Shelf";
import BookSearch, { SpineThumb } from "./BookSearch";
import useMyShelf from "../utils/useMyShelf";
import { usePhone } from "../utils/useMedia";
import styled from "@emotion/styled";
import theme from "../styles/theme";
import { Button, Drawer, Fill, Head, Label, Muted, Stack, Stats, TextButton, Textarea } from "./ui";

// 휴대폰 첫 화면에서 선반 아래에 두는 안내: 짧은 줄 하나와 "위로 올리면 다음 책장"
const FeedHint = styled.p`
  flex: none;
  height: ${theme.layout.feedHint}px;
  text-align: center;
  font-size: ${theme.size.hint}px;
  line-height: 1.2;
  color: var(--muted);
  &::before {
    content: "";
    display: block;
    width: 16px;
    margin: 0 auto 6px;
    border-top: 1px solid var(--muted);
  }
`;

// 남의 책장 한 개를 보여 주는 화면 조각입니다. 읽기 전용이고, 회원은 팔로우하거나 책을 추천하고 갈 수 있습니다.
//   variant="home"  : 첫 화면의 무작위 책장 — 주 버튼은 '다른 책장 →'(onNext)
//   variant="visit" : /shelf/<회원 ID> — 주 버튼은 '책 추천하고 가기'
//   tools : 버튼 줄 앞에 둘 것(첫 화면의 '책장 찾기' 칸)
//   feed  : 휴대폰 첫 화면(위로 올리면 다음 책장) — 버튼은 [팔로우] [책 추천하기]뿐이고, '다른 책장 →'은 없습니다.
export default function ShelfView({ shelf, variant = "visit", feed = false, onNext, nextBusy = false, onChanged, rightNote = "", tools = null }) {
  const { isAuthenticated } = useAuth();
  const phone = usePhone();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [recommending, setRecommending] = useState(false);
  const [picked, setPicked] = useState(null);
  const [memo, setMemo] = useState("");

  const { ownedBookIds, add, addingBookId } = useMyShelf();
  const isOwner = shelf.viewer.isOwner;
  // 이 책장과 내 책장에 함께 있는 책(로그인했을 때만 셉니다)
  const overlap = ownedBookIds && !isOwner ? shelf.items.filter((item) => ownedBookIds.has(item.book.id)).length : 0;
  const onShelf = useMemo(() => new Set(shelf.items.map((item) => item.book.goodsNo)), [shelf.items]);
  const done = shelf.items.filter((item) => item.status === "done").length;
  const refresh = () => {
    onChanged?.();
    queryClient.invalidateQueries({ queryKey: ["follows"] });
  };
  const toLogin = () => navigate("/login", { state: { from: location } });
  const closeRecommend = () => {
    setRecommending(false);
    setPicked(null);
    setMemo("");
  };

  const follow = useMutation({
    mutationFn: () => (shelf.viewer.followId ? followAPI.unfollow(shelf.viewer.followId) : followAPI.follow(shelf.ownerId)),
    onSuccess: () => {
      toast.success(shelf.viewer.followId ? "팔로우를 취소했습니다." : `${shelf.ownerName}의 책장을 팔로우했습니다.`);
      refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const recommend = useMutation({
    mutationFn: () => recommendationAPI.create({ ownerId: shelf.ownerId, goodsNo: picked.goodsNo, memo: memo.trim() }),
    onSuccess: () => {
      toast.success("책을 추천했습니다. 책장 주인이 꽂을지 정합니다.");
      closeRecommend();
      queryClient.invalidateQueries({ queryKey: ["recommendations-sent"] });
      refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const withdraw = useMutation({
    mutationFn: (item) => recommendationAPI.remove(item.id),
    onSuccess: () => {
      toast.success("추천을 거뒀습니다.");
      queryClient.invalidateQueries({ queryKey: ["recommendations-sent"] });
      refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  const recommendButton = !isOwner && (isAuthenticated || variant === "visit" || feed) && (
    <Button
      type="button"
      $primary={variant === "visit"}
      onClick={() => (isAuthenticated ? setRecommending(true) : toLogin())}
    >
      {feed ? "책 추천하기" : "책 추천하고 가기"}
    </Button>
  );
  // 휴대폰에서는 큰 숫자 통계 대신 한 줄로 줄여 보여 줍니다.
  const brief = (
    <>
      꽂은 책 {shelf.items.length} · 다 읽음 {done}
      {!feed && ` · 팔로워 ${shelf.followerCount}`}
      {overlap > 0 && ` · 나와 겹치는 책 ${overlap}`}
      {shelf.quoteCount > 0 && (
        <>
          {" · "}
          <Link to={`/shelf/${shelf.ownerId}/quotes`}>문장 {shelf.quoteCount} →</Link>
        </>
      )}
    </>
  );
  const memoId = `memo-${shelf.ownerId}`;

  return (
    <>
      <Head
        label={feed ? "오늘 만난 책장" : variant === "home" ? "지금 보는 책장" : isOwner ? "내 책장 · 다른 사람에게 보이는 모습" : "다른 사람의 책장 · 읽기 전용"}
        title={`${shelf.ownerName}의 책장`}
        brief={brief}
        stats={
          <Stats
            items={[
              [shelf.items.length, "권"],
              [done, "다 읽음"],
              [shelf.followerCount, "팔로워"],
              // 모은 문장이 있으면 그 수를 보여 주고, 누르면 모은 문장 화면으로 갑니다.
              ...(shelf.quoteCount > 0 ? [[shelf.quoteCount, "문장", false, `/shelf/${shelf.ownerId}/quotes`]] : []),
              ...(overlap > 0 ? [[overlap, "나와 겹치는 책", true]] : []),
            ]}
          />
        }
        actions={
          <>
            {tools}
            {isOwner ? (
              <Button as={Link} to="/my">
                내 책장으로 가기
              </Button>
            ) : (
              <Button
                type="button"
                $primary={feed && !shelf.viewer.followId}
                disabled={follow.isPending}
                aria-pressed={Boolean(shelf.viewer.followId)}
                onClick={() => (isAuthenticated ? follow.mutate() : toLogin())}
              >
                {shelf.viewer.followId ? "팔로우 중" : "팔로우"}
              </Button>
            )}
            {recommendButton}
            {variant === "home" && !feed && (
              <Button type="button" $primary disabled={nextBusy} aria-busy={nextBusy} onClick={onNext}>
                {nextBusy ? "고르는 중..." : "다른 책장 →"}
              </Button>
            )}
          </>
        }
      />
      <Fill style={{ minHeight: feed ? 12 : 24 }} />
      <Shelf
        items={shelf.items}
        mode="view"
        ownerName={shelf.ownerName}
        label={`${shelf.ownerName}의 책장`}
        emptyText="아직 꽂힌 책이 없는 책장입니다."
        ownedBookIds={isOwner ? null : ownedBookIds}
        onAdd={isOwner ? null : (item) => add(item.book, shelf.ownerId)}
        addingBookId={addingBookId}
        pile={{
          items: shelf.recommendations ?? [],
          mode: "visitor",
          busy: withdraw.isPending,
          onWithdraw: (item) => window.confirm("이 추천을 거둘까요?") && withdraw.mutate(item),
        }}
        note={phone ? "옆으로 넘기면 나머지 책 · 책등을 누르면 뽑아 봅니다" : "책등에 마우스를 올리면 책이 뽑힙니다"}
        rightNote={rightNote}
      />
      {feed && <FeedHint>위로 올리면 다음 책장</FeedHint>}

      {recommending && (
        <Drawer label={`${shelf.ownerName}의 책장에`} title="책 추천하고 가기" onClose={closeRecommend}>
          {!picked ? (
            <BookSearch
              inputId={`recommend-search-${shelf.ownerId}`}
              label="추천할 책의 제목이나 저자"
              renderAction={(item) =>
                onShelf.has(item.goodsNo) ? (
                  <Muted>이미 꽂힌 책</Muted>
                ) : (
                  <Button type="button" onClick={() => setPicked(item)} aria-label={`${item.title} 고르기`}>
                    이 책 고르기
                  </Button>
                )
              }
            />
          ) : (
            <Stack
              as="form"
              $gap={10}
              onSubmit={(event) => {
                event.preventDefault();
                if (memo.trim()) recommend.mutate();
              }}
            >
              <div style={{ display: "flex", gap: 18, marginBottom: 18 }}>
                <SpineThumb item={picked} />
                <div>
                  <strong style={{ fontSize: 16 }}>{picked.title}</strong>
                  <br />
                  <Muted $small>{[picked.author, picked.publisher].filter(Boolean).join(" · ")}</Muted>
                  <br />
                  <TextButton type="button" onClick={() => setPicked(null)} style={{ marginTop: 8 }}>
                    고른 책 · 다른 책 고르기
                  </TextButton>
                </div>
              </div>
              <Label as="label" htmlFor={memoId}>
                추천 이유
              </Label>
              <Textarea
                id={memoId}
                value={memo}
                onChange={(event) => setMemo(event.target.value)}
                maxLength={200}
                required
                autoFocus
                placeholder="이 책을 좋아하실 것 같은 이유를 적어 주세요."
              />
              <Muted $small>{memo.trim().length} / 200</Muted>
              <div style={{ marginTop: 8 }}>
                <Button type="submit" $primary disabled={!memo.trim() || recommend.isPending}>
                  {recommend.isPending ? "추천하는 중..." : "이 책 추천하기"}
                </Button>
              </div>
              <Muted $small style={{ marginTop: 14 }}>
                메모는 {shelf.ownerName} 님과 나만 읽을 수 있습니다
              </Muted>
            </Stack>
          )}
        </Drawer>
      )}
    </>
  );
}
