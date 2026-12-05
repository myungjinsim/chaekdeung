import React, { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { followAPI, messageOf, recommendationAPI } from "../services/api";
import Shelf from "./Shelf";
import RecommendPile, { ShelfBoard, ShelfSlot } from "./RecommendPile";
import BookSearch from "./BookSearch";
import SpinePhotoToggle from "./SpinePhotoToggle";
import useMyShelf from "../utils/useMyShelf";
import { Button, Display, Eyebrow, SectionTitle, TextButton, Textarea } from "./ui";

// 남의 책장 한 개를 보여 주는 화면 조각입니다(첫 화면의 무작위 책장, /shelf/<코드>가 함께 씁니다).
// 읽기 전용이고, 회원은 팔로우하거나 책을 추천하고 갈 수 있습니다.

const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px 32px;
  margin-bottom: 6px;
`;
const Facts = styled.p`
  font-size: 14px;
  color: var(--muted);
  margin-top: 6px;
`;
const Side = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
`;
const Recommend = styled.section`
  margin-top: 44px;
  max-width: 860px;
`;
const MemoBox = styled.form`
  margin-top: 18px;
  display: grid;
  gap: 10px;
  max-width: 620px;
  small {
    color: var(--muted);
  }
`;

export default function ShelfView({ shelf, eyebrow = "책장", actions = null, onChanged }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [recommending, setRecommending] = useState(false);
  const [picked, setPicked] = useState(null);
  const [memo, setMemo] = useState("");

  const { ownedBookIds, add, addingBookId } = useMyShelf();
  const items = useMemo(() => shelf.items.map((item) => ({ ...item, key: item.id })), [shelf.items]);
  // 이 책장과 내 책장에 함께 있는 책(로그인했을 때만 셉니다)
  const overlap = ownedBookIds && !shelf.viewer.isOwner ? shelf.items.filter((item) => ownedBookIds.has(item.book.id)).length : null;
  const onShelf = useMemo(() => new Set(shelf.items.map((item) => item.book.goodsNo)), [shelf.items]);
  const done = shelf.items.filter((item) => item.status === "done").length;
  const refresh = () => {
    onChanged?.();
    queryClient.invalidateQueries({ queryKey: ["follows"] });
  };
  const toLogin = () => navigate("/login", { state: { from: location } });

  const follow = useMutation({
    mutationFn: () => (shelf.viewer.followId ? followAPI.unfollow(shelf.viewer.followId) : followAPI.follow(shelf.code)),
    onSuccess: () => {
      toast.success(shelf.viewer.followId ? "팔로우를 취소했습니다." : `${shelf.ownerName}의 책장을 팔로우했습니다.`);
      refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const recommend = useMutation({
    mutationFn: () => recommendationAPI.create({ code: shelf.code, goodsNo: picked.goodsNo, memo: memo.trim() }),
    onSuccess: () => {
      toast.success("책을 놓고 갑니다. 책장 주인이 꽂을지 정합니다.");
      setPicked(null);
      setMemo("");
      setRecommending(false);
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

  return (
    <>
      <Head>
        <div>
          <Eyebrow>{eyebrow}</Eyebrow>
          <Display>{shelf.ownerName}의 책장</Display>
          <Facts>
            {shelf.items.length}권 · 다 읽음 {done}권 · 팔로워 {shelf.followerCount}명
            {shelf.visibility === "code" && " · 코드로만 볼 수 있는 책장"}
            {overlap !== null && overlap > 0 && (
              <strong style={{ color: "var(--ink)" }}> · 나와 겹치는 책 {overlap}권</strong>
            )}
          </Facts>
        </div>
        <Side>
          {shelf.viewer.isOwner ? (
            <Link to="/my">내 책장입니다 — 관리하러 가기</Link>
          ) : (
            <Button
              type="button"
              $solid={!shelf.viewer.followId}
              disabled={follow.isPending}
              aria-pressed={Boolean(shelf.viewer.followId)}
              onClick={() => (isAuthenticated ? follow.mutate() : toLogin())}
            >
              {shelf.viewer.followId ? "팔로우 중" : "팔로우"}
            </Button>
          )}
          {actions}
          <SpinePhotoToggle />
        </Side>
      </Head>

      <ShelfBoard>
        <ShelfSlot>
          <Shelf
            items={items}
            mode="view"
            label={`${shelf.ownerName}의 책장`}
            emptyText="아직 꽂힌 책이 없는 책장입니다."
            ownedBookIds={shelf.viewer.isOwner ? null : ownedBookIds}
            onAdd={shelf.viewer.isOwner ? null : (item) => add(item.book, shelf.code)}
            addingBookId={addingBookId}
          />
        </ShelfSlot>
        <RecommendPile
          items={shelf.recommendations}
          mode="visitor"
          busy={withdraw.isPending}
          onWithdraw={(item) => window.confirm("놓고 간 추천을 거둘까요?") && withdraw.mutate(item)}
        />
      </ShelfBoard>

      {!shelf.viewer.isOwner && (
        <Recommend aria-labelledby={`recommend-${shelf.code}`}>
          {!recommending ? (
            <p>
              <TextButton
                type="button"
                id={`recommend-${shelf.code}`}
                onClick={() => (isAuthenticated ? setRecommending(true) : toLogin())}
              >
                이 책장에 책 추천하고 가기
              </TextButton>
              <span style={{ color: "var(--muted)", marginLeft: 10, fontSize: 13 }}>
                {shelf.ownerName} 님이 좋아할 것 같은 책을 메모와 함께 놓고 갈 수 있습니다.
              </span>
            </p>
          ) : (
            <>
              <SectionTitle id={`recommend-${shelf.code}`} style={{ marginBottom: 14 }}>
                책 추천하고 가기
              </SectionTitle>
              {!picked ? (
                <BookSearch
                  inputId={`recommend-search-${shelf.code}`}
                  label="추천할 책의 제목이나 저자"
                  renderAction={(item) =>
                    onShelf.has(item.goodsNo) ? (
                      <span>이미 꽂혀 있음</span>
                    ) : (
                      <Button type="button" onClick={() => setPicked(item)} aria-label={`${item.title} 고르기`}>
                        고르기
                      </Button>
                    )
                  }
                />
              ) : (
                <MemoBox
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (memo.trim()) recommend.mutate();
                  }}
                >
                  <p>
                    <strong style={{ fontFamily: "var(--serif)", fontSize: 17 }}>{picked.title}</strong>{" "}
                    <span style={{ color: "var(--muted)", fontSize: 13 }}>{picked.author}</span>{" "}
                    <TextButton type="button" $muted onClick={() => setPicked(null)}>
                      다른 책 고르기
                    </TextButton>
                  </p>
                  <label htmlFor={`memo-${shelf.code}`} style={{ fontWeight: 700, fontSize: 13 }}>
                    추천하는 이유 (책장 주인만 읽습니다)
                  </label>
                  <Textarea
                    id={`memo-${shelf.code}`}
                    value={memo}
                    onChange={(event) => setMemo(event.target.value)}
                    maxLength={200}
                    required
                    style={{ minHeight: 96, background: "#f3e27c" }}
                    placeholder="이 책을 좋아하실 것 같은 이유를 적어 주세요."
                  />
                  <small>{memo.trim().length}/200자</small>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <Button type="submit" $solid disabled={!memo.trim() || recommend.isPending}>
                      {recommend.isPending ? "놓는 중..." : "놓고 가기"}
                    </Button>
                    <TextButton type="button" $muted onClick={() => setRecommending(false)}>
                      그만두기
                    </TextButton>
                  </div>
                </MemoBox>
              )}
              {!picked && (
                <p style={{ marginTop: 12 }}>
                  <TextButton type="button" $muted onClick={() => setRecommending(false)}>
                    그만두기
                  </TextButton>
                </p>
              )}
            </>
          )}
        </Recommend>
      )}
    </>
  );
}
