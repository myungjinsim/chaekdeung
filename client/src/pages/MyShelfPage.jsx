import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, recommendationAPI, shelfAPI } from "../services/api";
import Shelf from "../components/Shelf";
import RecommendPile, { ShelfBoard, ShelfSlot } from "../components/RecommendPile";
import SpinePhotoToggle from "../components/SpinePhotoToggle";
import BookSearch from "../components/BookSearch";
import { Button, Display, Eyebrow, ErrorText, Notice, Page, SectionTitle, Tab, Tabs, TextButton } from "../components/ui";
import { STATUS_LABEL } from "../utils/spine";

const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 32px;
  margin-bottom: 6px;
`;
const Section = styled.section`
  margin-top: 64px;
`;
const FILTERS = [["all", "전체"], ...Object.entries(STATUS_LABEL)];

export default function MyShelfPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [busyKey, setBusyKey] = useState(null);
  const { data: shelf = [], isPending, isError, error } = useQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine });
  // 다른 회원이 내 책장 옆에 놓고 간 책(결정을 기다리는 추천)
  const { data: received = [] } = useQuery({ queryKey: ["recommendations-received"], queryFn: recommendationAPI.received });

  const counts = useMemo(() => {
    const result = { all: shelf.length, to_read: 0, reading: 0, done: 0 };
    for (const item of shelf) result[item.status] += 1;
    return result;
  }, [shelf]);
  const items = useMemo(
    () => shelf.filter((item) => filter === "all" || item.status === filter).map((item) => ({ ...item, key: item.id })),
    [shelf, filter],
  );
  const onShelf = useMemo(() => new Set(shelf.map((item) => item.book.goodsNo)), [shelf]);

  // 읽기 상태 바꾸기: 화면을 먼저 바꿔 색이 바로 차오르게 하고, 서버가 거절하면 되돌립니다.
  const changeStatus = async (item, status) => {
    const previous = queryClient.getQueryData(["shelf"]);
    setBusyKey(item.id);
    queryClient.setQueryData(["shelf"], (list = []) =>
      list.map((entry) => (entry.id === item.id ? { ...entry, status } : entry)),
    );
    try {
      const saved = await shelfAPI.setStatus(item.id, status);
      queryClient.setQueryData(["shelf"], (list = []) => list.map((entry) => (entry.id === item.id ? saved : entry)));
    } catch (failure) {
      queryClient.setQueryData(["shelf"], previous);
      toast.error(messageOf(failure));
    } finally {
      setBusyKey(null);
    }
  };

  const remove = async (item) => {
    const warning = item.review ? "\n이 책에 쓴 감상평도 함께 지워집니다." : "";
    if (!window.confirm(`'${item.book.title}'을(를) 책장에서 뺄까요?${warning}`)) return;
    try {
      await shelfAPI.remove(item.id);
      queryClient.setQueryData(["shelf"], (list = []) => list.filter((entry) => entry.id !== item.id));
      toast.success("책장에서 뺐습니다.");
    } catch (failure) {
      toast.error(messageOf(failure));
    }
  };

  const add = useMutation({
    mutationFn: (goodsNo) => shelfAPI.add({ goodsNo }),
    onSuccess: (item) => {
      queryClient.setQueryData(["shelf"], (list = []) => [...list, item]);
      queryClient.invalidateQueries({ queryKey: ["yes24-search"] });
      setFilter("all");
      toast.success(`'${item.book.title}'을(를) 책장에 꽂았습니다.`);
    },
    onError: (failure) => toast.error(messageOf(failure)),
  });

  // 추천받은 책을 꽂을지 돌려보낼지 정합니다. 꽂으면 '읽을 책'으로 책장에 들어옵니다.
  const decide = useMutation({
    mutationFn: ({ item, action }) => (action === "shelve" ? recommendationAPI.shelve(item.id) : recommendationAPI.giveBack(item.id)),
    onSuccess: (_result, { item, action }) => {
      queryClient.invalidateQueries({ queryKey: ["recommendations-received"] });
      if (action === "shelve") {
        queryClient.invalidateQueries({ queryKey: ["shelf"] });
        setFilter("all");
        toast.success(`'${item.book.title}'을(를) 책장에 꽂았습니다. ${item.recommenderName} 님의 추천으로 남습니다.`);
      } else {
        toast.success("추천받은 책을 돌려보냈습니다.");
      }
    },
    onError: (failure) => toast.error(messageOf(failure)),
  });

  // 내 책장의 주소(/shelf/<내 회원 ID>)를 복사합니다.
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/shelf/${user.id}`);
      toast.success("내 책장 주소를 복사했습니다.");
    } catch {
      toast.error("복사하지 못했습니다. 주소창의 주소를 직접 복사해 주세요.");
    }
  };

  if (isPending) return <Notice role="status">책장을 가져오는 중...</Notice>;

  return (
    <Page>
      <Head>
        <div>
          <Eyebrow>내 책장</Eyebrow>
          <Display>{user.name}의 책장</Display>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "8px 28px" }}>
        <Tabs role="group" aria-label="읽기 상태 필터">
          {FILTERS.map(([value, text]) => (
            <Tab key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {text}
              <span>{counts[value]}</span>
            </Tab>
          ))}
        </Tabs>
        <SpinePhotoToggle />
        </div>
      </Head>
      {isError ? (
        <ErrorText role="alert">{messageOf(error)}</ErrorText>
      ) : (
        <ShelfBoard>
          <ShelfSlot>
            <Shelf
              items={items}
              mode="own"
              label={`${user.name}의 책장`}
              busyKey={busyKey}
              onStatusChange={changeStatus}
              onRemove={remove}
              emptyText={
                shelf.length
                  ? "이 상태의 책이 없습니다."
                  : "아직 꽂힌 책이 없습니다. 아래에서 책을 찾아 꽂아 보세요. 안 읽은 책은 무채색으로, 다 읽으면 색이 들어옵니다."
              }
            />
          </ShelfSlot>
          <RecommendPile
            items={received}
            mode="owner"
            busy={decide.isPending}
            onShelve={(item) => decide.mutate({ item, action: "shelve" })}
            onReturn={(item) =>
              window.confirm(`${item.recommenderName} 님이 놓고 간 '${item.book.title}'을(를) 돌려보낼까요?`) &&
              decide.mutate({ item, action: "return" })
            }
          />
        </ShelfBoard>
      )}

      <Section aria-labelledby="add-title">
        <SectionTitle id="add-title" style={{ marginBottom: 14 }}>
          책 꽂기
        </SectionTitle>
        <BookSearch
          renderAction={(item) =>
            onShelf.has(item.goodsNo) ? (
              <span>꽂혀 있음</span>
            ) : (
              <Button
                type="button"
                disabled={add.isPending}
                onClick={() => add.mutate(item.goodsNo)}
                aria-label={`${item.title} 책장에 꽂기`}
              >
                {add.isPending && add.variables === item.goodsNo ? "꽂는 중..." : "꽂기"}
              </Button>
            )
          }
        />
      </Section>

      <Section aria-labelledby="share-title">
        <SectionTitle id="share-title" style={{ marginBottom: 10 }}>
          내 책장 보여 주기
        </SectionTitle>
        <p style={{ fontSize: 14, color: "var(--muted)" }}>
          내 책장은 누구나 읽기 전용으로 볼 수 있습니다.{" "}
          <TextButton type="button" onClick={copyAddress}>
            내 책장 주소 복사
          </TextButton>
        </p>
        <p style={{ marginTop: 14, fontSize: 14 }}>
          <Link to="/activity">내가 추천한 책과 책등 사진 제보 보기</Link>
        </p>
      </Section>
    </Page>
  );
}
