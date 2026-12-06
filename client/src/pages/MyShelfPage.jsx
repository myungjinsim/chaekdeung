import React, { useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, recommendationAPI, shelfAPI } from "../services/api";
import Shelf from "../components/shelf/Shelf";
import { ShelfWaiting } from "../components/shelf/ShelfSkeleton";
import AddBookDrawer from "../components/AddBookDrawer";
import ShareShelfDrawer from "../components/ShareShelfDrawer";
import {
  Actions,
  Baseline,
  Button,
  ErrorText,
  Fill,
  Head,
  Heading,
  Input,
  Muted,
  Notice,
  Screen,
  Stack,
  Stats,
  Tab,
  Tabs,
  TextButton,
} from "../components/ui";
import { STATUS_LABEL } from "../utils/spine";
import { firstStep, saveStep, savedStep } from "../utils/onboarding";
import usePageTitle from "../utils/usePageTitle";
import { usePhone } from "../utils/useMedia";

const FILTERS = [["all", "전체"], ...Object.entries(STATUS_LABEL)];

export default function MyShelfPage() {
  usePageTitle("내 책장");
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  // 휴대폰에서는 숫자 통계 없이 이름 아래에 필터 탭 한 줄, 그 아래에 작은 버튼 한 줄을 둡니다.
  const phone = usePhone();
  const [busyKey, setBusyKey] = useState(null);
  // 책 꽂기 창: null이면 닫힘, 문자열이면 그 검색어로 열림
  const [adding, setAdding] = useState(null);
  // 책장 인증하기 창(내 책장을 그림 한 장으로 저장)
  const [sharing, setSharing] = useState(false);
  const [saved, setSaved] = useState(() => savedStep(user));
  const [firstQuery, setFirstQuery] = useState("");
  const { data: shelf = [], isPending, isError, error } = useQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine });
  // 다른 회원이 내 책장에 추천한 책(결정을 기다리는 추천)
  const { data: received = [] } = useQuery({ queryKey: ["recommendations-received"], queryFn: recommendationAPI.received });

  const counts = useMemo(() => {
    const result = { all: shelf.length, to_read: 0, reading: 0, done: 0 };
    for (const item of shelf) result[item.status] += 1;
    return result;
  }, [shelf]);
  const items = useMemo(() => shelf.filter((item) => filter === "all" || item.status === filter), [shelf, filter]);

  // 읽기 상태 바꾸기: 화면을 먼저 바꿔 책등이 바로 차오르게 하고, 서버가 거절하면 되돌립니다.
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

  // 책 순서 바꾸기: 화면을 먼저 새 순서로 바꾸고 한 번의 요청으로 저장합니다. 저장하지 못하면 원래 순서로 되돌리고 알립니다.
  const reorder = async (keys) => {
    const previous = queryClient.getQueryData(["shelf"]) ?? [];
    const byId = new Map(previous.map((entry) => [String(entry.id), entry]));
    const next = keys.map((key) => byId.get(key)).filter(Boolean);
    if (next.length !== previous.length) return;
    queryClient.setQueryData(["shelf"], next);
    try {
      await shelfAPI.reorder(next.map((entry) => entry.id));
    } catch (failure) {
      queryClient.setQueryData(["shelf"], previous);
      toast.error(`순서를 저장하지 못해 원래대로 되돌렸습니다. ${messageOf(failure)}`);
    }
  };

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
  const finishOnboarding = () => {
    saveStep(user, "done");
    setSaved("done");
  };

  if (isPending)
    return (
      <Screen>
        <ShelfWaiting headLabel="내 책장" title={`${user.name}의 책장`} label="책장을 가져오는 중" />
      </Screen>
    );

  const empty = shelf.length === 0;
  // 내가 모은 문장의 수(책마다 센 것을 더합니다). 숫자 줄에서 누르면 모은 문장 화면으로 갑니다.
  const quoteCount = shelf.reduce((sum, item) => sum + (item.quoteCount ?? 0), 0);
  // 방금 가입한 회원은 이름부터 정합니다.
  const step = saved ?? firstStep(user, empty);
  if (step === "name") return <Navigate to="/welcome" replace />;
  // 책장 만들기 흐름: 빈 책장에는 첫 책 꽂기(2/3), 몇 권 꽂은 뒤에는 한 번만 뜨는 안내(3/3)
  const welcome = step === "books" && !empty && adding === null;
  const aside = empty ? (
    <Stack $gap={14}>
      <Heading>첫 책을 꽂아 보세요</Heading>
      <p>읽은 책이나 읽고 싶은 책을 검색해 꽂습니다. 꽂으면 무채색 책등으로 들어가고, 다 읽으면 실제 책등으로 채워집니다.</p>
      <Actions
        as="form"
        role="search"
        style={{ flexWrap: "nowrap", alignItems: "flex-end", gap: 20, marginTop: 6 }}
        onSubmit={(event) => {
          event.preventDefault();
          setAdding(firstQuery.trim());
        }}
      >
        <label className="sr-only" htmlFor="first-book">
          책 제목이나 저자
        </label>
        <Input
          $large
          id="first-book"
          value={firstQuery}
          onChange={(event) => setFirstQuery(event.target.value)}
          placeholder="책 제목이나 저자"
          maxLength={60}
          autoComplete="off"
        />
        <Button type="submit" $primary>
          검색
        </Button>
      </Actions>
      <p style={{ marginTop: 12 }}>
        <TextButton as={Link} to="/" $ink>
          남의 책장을 구경하다 꽂아 올 수도 있습니다 →
        </TextButton>
      </p>
    </Stack>
  ) : welcome ? (
    <Stack $gap={14}>
      <Heading>책장이 생겼어요</Heading>
      <p>이제 다른 사람의 책장을 구경해 보세요. 끌리는 책은 뽑아 보고 내 책장에 꽂을 수 있습니다.</p>
      <Actions style={{ gap: 16, marginTop: 6 }}>
        <Button
          type="button"
          $primary
          onClick={() => {
            finishOnboarding();
            navigate("/");
          }}
        >
          책장 구경하러 가기 →
        </Button>
        <TextButton
          type="button"
          onClick={() => {
            finishOnboarding();
            setAdding("");
          }}
        >
          계속 꽂기
        </TextButton>
      </Actions>
    </Stack>
  ) : null;
  const stepMark = step === "books" ? (empty ? "2 / 3" : welcome ? "3 / 3" : null) : null;
  const addButton = (
    <Button type="button" $primary onClick={() => setAdding("")}>
      + 책 꽂기
    </Button>
  );

  return (
    <Screen>
      <Head
        label="내 책장"
        title={`${user.name}의 책장`}
        stats={
          phone ? (
            stepMark && <Muted $small style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{stepMark}</Muted>
          ) : (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <Stats
              items={[
                [counts.all, "권"],
                ...(empty ? [] : [[counts.done, "다 읽음"], [counts.to_read, "읽을 책"]]),
                ...(quoteCount > 0 ? [[quoteCount, "문장", false, "/my/quotes"]] : []),
                ...(received.length ? [[received.length, "추천받은 책"]] : []),
              ]}
            />
            {stepMark && <Muted $small style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{stepMark}</Muted>}
          </div>
          )
        }
        actions={
          !empty && (
            <>
              {/* 휴대폰에서는 주 버튼(책 꽂기)이 맨 앞에 옵니다. */}
              {phone && addButton}
              <Button type="button" onClick={() => setSharing(true)}>
                책장 인증하기
              </Button>
              <Button type="button" onClick={copyAddress}>
                주소 복사
              </Button>
              {!phone && addButton}
            </>
          )
        }
      >
        {!empty && (
          <Tabs role="group" aria-label="읽기 상태로 찾기" style={{ marginTop: phone ? 6 : 26 }}>
            {FILTERS.map(([value, text]) => (
              <Tab key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {text} {counts[value]}
              </Tab>
            ))}
          </Tabs>
        )}
      </Head>
      {isError && (
        <Notice as="div">
          <ErrorText role="alert">{messageOf(error)}</ErrorText>
        </Notice>
      )}
      <Fill style={{ minHeight: 24 }} />
      <Shelf
        items={items}
        mode="own"
        label={`${user.name}의 책장`}
        busyKey={busyKey}
        onStatusChange={changeStatus}
        onRemove={remove}
        // 순서는 '전체'를 볼 때만 바꿀 수 있습니다(상태로 골라 보는 중에는 책장 전체의 순서를 알 수 없음).
        onReorder={filter === "all" ? reorder : null}
        ghosts={empty}
        emptyText="이 상태의 책이 없습니다."
        aside={aside}
        pile={{
          items: received,
          mode: "owner",
          busy: decide.isPending,
          onShelve: (item) => decide.mutate({ item, action: "shelve" }),
          onReturn: (item) =>
            window.confirm(`${item.recommenderName} 님이 추천한 '${item.book.title}'을(를) 돌려보낼까요?`) &&
            decide.mutate({ item, action: "return" }),
        }}
        note={
          empty
            ? "아직 꽂힌 책이 없습니다"
            : phone
              ? filter === "all"
                ? "꾹 눌러 순서 바꾸기"
                : "순서는 '전체'에서 바꿀 수 있습니다"
              : filter === "all"
                ? "다 읽은 책은 실제 책등으로, 아직 안 읽은 책은 제목만 · 꾹 눌러 순서를 바꿀 수 있습니다"
                : "다 읽은 책은 실제 책등으로, 아직 안 읽은 책은 제목만 · 순서는 '전체'에서 바꿀 수 있습니다"
        }
        openNote="상태를 바꾸면 책등이 채워집니다"
        rightNote={empty || phone ? "" : `${items.length}권`}
      />
      {adding !== null && <AddBookDrawer shelf={shelf} initialQuery={adding} onClose={() => setAdding(null)} />}
      {sharing && <ShareShelfDrawer shelf={shelf} ownerName={user.name} onCopyAddress={copyAddress} onClose={() => setSharing(false)} />}
    </Screen>
  );
}
