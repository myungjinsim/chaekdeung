import React from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { messageOf, recommendationAPI, spineAPI } from "../services/api";
import theme from "../styles/theme";
import {
  Baseline,
  ErrorText,
  Fill,
  Head,
  Label,
  Muted,
  Row,
  RowMain,
  Rows,
  Screen,
  TextButton,
  mobile,
} from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 내가 보낸 것들: 남의 책장에 한 추천과, 올린 책등 사진 제보의 처리 상태를 봅니다.
const Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 96px;
  padding: 44px var(--side) 48px;
  ${mobile} {
    grid-template-columns: minmax(0, 1fr);
  }
`;
// 처리 상태: 기다리는 중은 흐리게, 나머지는 검정
const State = styled.span`
  flex: none;
  font-size: ${theme.size.small}px;
  &[data-tone="wait"] {
    color: var(--muted);
  }
`;
const RECOMMEND_STATE = { pending: ["기다리는 중", "wait"], shelved: ["꽂힘", "yes"], returned: ["돌려보냄", "no"] };
const SPINE_STATE = { pending: ["심사 대기", "wait"], approved: ["승인", "yes"], rejected: ["반려", "no"] };
const day = (value) => new Date(value).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

export default function ActivityPage() {
  usePageTitle("추천과 제보");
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
    <Screen>
      <Head label="내가 보낸 것" title="추천과 제보" />
      <Columns>
        <section aria-labelledby="sent-title">
          <Label id="sent-title" style={{ marginBottom: 10 }}>
            내가 추천한 책
          </Label>
          {sent.isPending && <Muted role="status">가져오는 중...</Muted>}
          {sent.isError && <ErrorText role="alert">{messageOf(sent.error)}</ErrorText>}
          {sent.data?.length === 0 && (
            <Muted>아직 추천한 책이 없습니다. 다른 사람의 책장에서 '책 추천하고 가기'를 눌러 보세요.</Muted>
          )}
          <Rows>
            {sent.data?.map((item) => {
              const [text, tone] = RECOMMEND_STATE[item.status];
              return (
                <Row key={item.id} style={{ alignItems: "baseline" }}>
                  <RowMain>
                    <strong>
                      <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
                    </strong>
                    <span>
                      {item.ownerName}의 책장 · {day(item.createdAt)}
                    </span>
                    <p style={{ marginTop: 4, whiteSpace: "pre-wrap", fontSize: theme.size.small }}>{item.memo}</p>
                  </RowMain>
                  <State data-tone={tone}>{text}</State>
                  {item.status === "pending" && (
                    <TextButton
                      type="button"
                      disabled={withdraw.isPending}
                      onClick={() => window.confirm("이 추천을 거둘까요?") && withdraw.mutate(item.id)}
                    >
                      거두기
                    </TextButton>
                  )}
                </Row>
              );
            })}
          </Rows>
        </section>

        <section aria-labelledby="spine-title">
          <Label id="spine-title" style={{ marginBottom: 10 }}>
            내 책등 사진 제보
          </Label>
          {spines.isPending && <Muted role="status">가져오는 중...</Muted>}
          {spines.isError && <ErrorText role="alert">{messageOf(spines.error)}</ErrorText>}
          {spines.data?.length === 0 && (
            <Muted>
              아직 올린 사진이 없습니다. 책등 사진이 없는 책을 꽂아 두었다면 책 상세에서 사진을 올릴 수 있습니다.
            </Muted>
          )}
          <Rows>
            {spines.data?.map((item) => {
              const [text, tone] = SPINE_STATE[item.status];
              return (
                <Row key={item.id} style={{ alignItems: "baseline" }}>
                  <RowMain>
                    <strong>
                      <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
                    </strong>
                    <span>{day(item.createdAt)}에 올림</span>
                    {item.status === "rejected" && (
                      <p style={{ marginTop: 4, fontSize: theme.size.small }}>
                        반려 사유: {item.rejectReason || "사유가 적혀 있지 않습니다."}
                      </p>
                    )}
                  </RowMain>
                  <State data-tone={tone}>{text}</State>
                  {item.status === "pending" && (
                    <TextButton
                      type="button"
                      disabled={cancel.isPending}
                      onClick={() => window.confirm("이 제보를 취소할까요?") && cancel.mutate(item.id)}
                    >
                      취소
                    </TextButton>
                  )}
                </Row>
              );
            })}
          </Rows>
        </section>
      </Columns>
      <Fill />
      <Baseline left="추천은 책장 주인이 꽂거나 돌려보내고, 제보는 관리자가 확인합니다" />
    </Screen>
  );
}
