import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { followAPI, messageOf } from "../services/api";
import Shelf from "../components/Shelf";
import SpinePhotoToggle from "../components/SpinePhotoToggle";
import useMyShelf from "../utils/useMyShelf";
import { Display, ErrorText, Eyebrow, Notice, Page, TextButton } from "../components/ui";

// 팔로우한 책장 모아 보기: 책장마다 선반 한 줄씩 세로로 쌓습니다.

const Row = styled.section`
  margin-top: 56px;
`;
const RowHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 18px;
  h2 {
    font-family: var(--serif);
    font-weight: 400;
    font-size: clamp(22px, 3vw, 32px);
    line-height: 1.2;
  }
  h2 a {
    text-decoration: none;
  }
  h2 a:hover {
    text-decoration: underline;
  }
  span {
    color: var(--muted);
    font-size: 13.5px;
  }
`;
const Hidden = styled.p`
  padding: 28px 0 14px;
  border-bottom: 3px solid var(--line);
  color: var(--muted);
`;

export default function FollowingPage() {
  const queryClient = useQueryClient();
  const { ownedBookIds, add, addingBookId } = useMyShelf();
  const { data = [], isPending, isError, error } = useQuery({ queryKey: ["follows"], queryFn: followAPI.list });
  const unfollow = useMutation({
    mutationFn: (followId) => followAPI.unfollow(followId),
    onSuccess: () => {
      toast.success("팔로우를 취소했습니다.");
      queryClient.invalidateQueries({ queryKey: ["follows"] });
    },
    onError: (failure) => toast.error(messageOf(failure)),
  });

  if (isPending) return <Notice role="status">팔로우한 책장을 가져오는 중...</Notice>;

  return (
    <Page>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "8px 28px" }}>
        <div>
          <Eyebrow>모아 보기</Eyebrow>
          <Display>팔로우한 책장</Display>
        </div>
        <SpinePhotoToggle />
      </div>
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {!isError && !data.length && (
        <p style={{ marginTop: 20, color: "var(--muted)" }}>
          아직 팔로우한 책장이 없습니다. <Link to="/">첫 화면</Link>에서 마음에 드는 책장을 팔로우해 보세요.
        </p>
      )}
      {data.map((shelf) => (
        <Row key={shelf.followId} aria-label={`${shelf.ownerName}의 책장`}>
          <RowHead>
            <h2>
              {shelf.visible ? (
                <Link to={`/shelf/${shelf.code}`}>{shelf.ownerName}의 책장</Link>
              ) : (
                `${shelf.ownerName}의 책장`
              )}
            </h2>
            <span>{shelf.visible ? `${shelf.items.length}권` : "비공개"}</span>
            <TextButton
              type="button"
              $muted
              style={{ fontSize: 13 }}
              disabled={unfollow.isPending}
              onClick={() => unfollow.mutate(shelf.followId)}
            >
              팔로우 취소
            </TextButton>
          </RowHead>
          {shelf.visible ? (
            <Shelf
              mode="view"
              label={`${shelf.ownerName}의 책장`}
              items={shelf.items.map((item) => ({ ...item, key: item.id }))}
              emptyText="아직 꽂힌 책이 없는 책장입니다."
              ownedBookIds={ownedBookIds}
              onAdd={(item) => add(item.book, shelf.code)}
              addingBookId={addingBookId}
            />
          ) : (
            <Hidden>주인이 '코드로만 보기'로 바꾼 책장입니다. 책장 코드를 알면 위의 코드 입력 칸으로 열 수 있습니다.</Hidden>
          )}
        </Row>
      ))}
    </Page>
  );
}
