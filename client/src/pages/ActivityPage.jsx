import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { messageOf, recommendationAPI, spineAPI } from "../services/api";
import { Display, ErrorText, Eyebrow, Notice, Page, SectionTitle, TextButton } from "../components/ui";

// 내가 보낸 것들: 남의 책장에 놓고 온 추천과, 올린 책등 사진 제보의 처리 상태를 봅니다.

const List = styled.ul`
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  border-top: 1.5px solid var(--ink);
  max-width: 900px;
`;
const Item = styled.li`
  display: grid;
  grid-template-columns: 6.5rem 1fr auto;
  gap: 6px 20px;
  align-items: baseline;
  padding: 14px 0;
  border-bottom: 1px solid var(--hair);
  font-size: 14px;
  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;
const State = styled.strong`
  font-size: 13px;
  &[data-tone="wait"] {
    color: var(--muted);
  }
  &[data-tone="no"] {
    color: var(--warn);
  }
`;
const RECOMMEND_STATE = { pending: ["기다리는 중", "wait"], shelved: ["꽂힘", "yes"], returned: ["돌려보냄", "no"] };
const SPINE_STATE = { pending: ["심사 대기", "wait"], approved: ["승인", "yes"], rejected: ["반려", "no"] };
const day = (value) => new Date(value).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

export default function ActivityPage() {
  const queryClient = useQueryClient();
  const sent = useQuery({ queryKey: ["recommendations-sent"], queryFn: recommendationAPI.sent });
  const spines = useQuery({ queryKey: ["spines-mine"], queryFn: spineAPI.mine });
  const withdraw = useMutation({
    mutationFn: (id) => recommendationAPI.remove(id),
    onSuccess: () => {
      toast.success("추천을 거뒀습니다.");
      queryClient.invalidateQueries({ queryKey: ["recommendations-sent"] });
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const cancel = useMutation({
    mutationFn: (id) => spineAPI.remove(id),
    onSuccess: () => {
      toast.success("제보를 취소했습니다.");
      queryClient.invalidateQueries({ queryKey: ["spines-mine"] });
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  return (
    <Page>
      <Eyebrow>내가 보낸 것</Eyebrow>
      <Display>추천과 제보</Display>

      <section style={{ marginTop: 48 }} aria-labelledby="sent-title">
        <SectionTitle id="sent-title">내가 추천한 책</SectionTitle>
        {sent.isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
        {sent.isError && <ErrorText role="alert">{messageOf(sent.error)}</ErrorText>}
        {sent.data?.length === 0 && (
          <p style={{ marginTop: 14, color: "var(--muted)" }}>
            아직 추천한 책이 없습니다. 다른 사람의 책장에서 '책 추천하고 가기'를 눌러 보세요.
          </p>
        )}
        {sent.data?.length > 0 && (
          <List>
            {sent.data.map((item) => {
              const [text, tone] = RECOMMEND_STATE[item.status];
              return (
                <Item key={item.id}>
                  <State data-tone={tone}>{text}</State>
                  <div>
                    <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
                    <span style={{ color: "var(--muted)" }}>
                      {" "}
                      → {item.ownerName}의 책장 · {day(item.createdAt)}
                    </span>
                    <p style={{ marginTop: 4, color: "var(--muted)", whiteSpace: "pre-wrap" }}>{item.memo}</p>
                  </div>
                  {item.status === "pending" && (
                    <TextButton
                      type="button"
                      $muted
                      disabled={withdraw.isPending}
                      onClick={() => window.confirm("이 추천을 거둘까요?") && withdraw.mutate(item.id)}
                    >
                      거두기
                    </TextButton>
                  )}
                </Item>
              );
            })}
          </List>
        )}
      </section>

      <section style={{ marginTop: 72 }} aria-labelledby="spine-title">
        <SectionTitle id="spine-title">내 책등 사진 제보</SectionTitle>
        {spines.isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
        {spines.isError && <ErrorText role="alert">{messageOf(spines.error)}</ErrorText>}
        {spines.data?.length === 0 && (
          <p style={{ marginTop: 14, color: "var(--muted)" }}>
            아직 올린 사진이 없습니다. 책등 사진이 없는 책을 꽂아 두었다면 책 상세에서 사진을 올릴 수 있습니다.
          </p>
        )}
        {spines.data?.length > 0 && (
          <List>
            {spines.data.map((item) => {
              const [text, tone] = SPINE_STATE[item.status];
              return (
                <Item key={item.id}>
                  <State data-tone={tone}>{text}</State>
                  <div>
                    <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
                    <span style={{ color: "var(--muted)" }}> · {day(item.createdAt)}에 올림</span>
                    {item.status === "rejected" && (
                      <p style={{ marginTop: 4 }}>반려 사유: {item.rejectReason || "사유가 적혀 있지 않습니다."}</p>
                    )}
                  </div>
                  {item.status === "pending" && (
                    <TextButton
                      type="button"
                      $muted
                      disabled={cancel.isPending}
                      onClick={() => window.confirm("이 제보를 취소할까요?") && cancel.mutate(item.id)}
                    >
                      취소
                    </TextButton>
                  )}
                </Item>
              );
            })}
          </List>
        )}
      </section>
    </Page>
  );
}
