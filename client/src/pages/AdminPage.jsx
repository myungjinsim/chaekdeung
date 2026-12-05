import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { authAPIService } from "../services/authApi";
import { bookAPI, messageOf, recommendationAPI, reviewAPI, spineAPI } from "../services/api";
import theme from "../styles/theme";
import { inkOn } from "../utils/spine";
import Spine from "../components/shelf/Spine";
import {
  Actions,
  Baseline,
  Button,
  ErrorText,
  Field,
  Fill,
  Head,
  Input,
  Muted,
  Pad,
  Row,
  RowMain,
  Rows,
  Screen,
  Stack,
  Tab,
  Tabs,
  TextButton,
  Textarea,
  mobile,
} from "../components/ui";

// 관리자 화면: 책등 제보(승인·반려) / 감상평 / 추천 메모 / 책 / 회원.
// 여기서 보이는 버튼과 관계없이, 실제 권한은 서버(관리자 확인)와 DB(RLS 정책)가 다시 확인합니다.
const { size } = theme;
const SPINE = { width: 44, height: 300 };

const Cards = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 48px 32px;
  ${mobile} {
    grid-template-columns: minmax(0, 1fr);
  }
`;
// 책등 두 개를 나란히 세워 비교합니다(지금 보이는 만든 책등 / 제보된 사진).
const Compare = styled.div`
  display: flex;
  gap: 40px;
  figure {
    display: grid;
    gap: 12px;
  }
  figcaption {
    font-size: ${size.label}px;
    color: var(--muted);
  }
  figure:last-of-type figcaption {
    color: var(--ink);
  }
`;
const Body = styled.p`
  font-size: ${size.body}px;
  line-height: 1.65;
  white-space: pre-wrap;
`;
const useFail = () => (error) => toast.error(messageOf(error));
const day = (value) => new Date(value).toLocaleDateString("ko-KR");
const PROVIDER = { email: "이메일", google: "Google", "custom:naver": "네이버" };

export default function AdminPage() {
  const [tab, setTab] = useState("spines");
  // 탭마다 몇 건인지 함께 보여 줍니다(각 탭이 쓰는 것과 같은 요청이라 한 번만 받습니다).
  const spines = useQuery({ queryKey: ["admin-spines", "pending"], queryFn: () => spineAPI.list("pending") });
  const reviews = useQuery({ queryKey: ["admin-reviews"], queryFn: reviewAPI.recent });
  const memos = useQuery({ queryKey: ["admin-memos"], queryFn: recommendationAPI.all });
  const books = useQuery({ queryKey: ["admin-books", ""], queryFn: () => bookAPI.list({ sort: "recent", limit: 60 }) });
  const users = useQuery({ queryKey: ["admin-users"], queryFn: authAPIService.getAllUsers });
  const TABS = [
    ["spines", "책등 제보", spines.data?.length, SpineTab],
    ["reviews", "감상평", reviews.data?.length, ReviewTab],
    ["memos", "추천 메모", memos.data?.length, MemoTab],
    ["books", "책", books.data?.total, BookTab],
    ["users", "회원", users.data?.data?.users?.length, UserTab],
  ];
  const [, title, , Content] = TABS.find(([value]) => value === tab);
  return (
    <Screen>
      <Head label="관리" title={title}>
        <Tabs role="group" aria-label="관리 항목" style={{ marginTop: 26 }}>
          {TABS.map(([value, text, count]) => (
            <Tab key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>
              {text}
              {count !== undefined && ` ${count}`}
            </Tab>
          ))}
        </Tabs>
      </Head>
      <Content />
    </Screen>
  );
}

// 가져오는 중·실패·없음 안내(탭들이 함께 씁니다)
function Status({ query, empty, emptyText }) {
  if (query.isPending) return <Muted role="status">가져오는 중...</Muted>;
  if (query.isError) return <ErrorText role="alert">{messageOf(query.error)}</ErrorText>;
  if (empty) return <Muted>{emptyText}</Muted>;
  return null;
}
// 탭의 본문 틀: 본문, 그리고 화면 맨 아래의 선반 선과 안내
function TabBody({ label, left, right = null, children }) {
  return (
    <>
      <Pad as="section" aria-label={label} style={{ paddingTop: 44, paddingBottom: 48 }}>
        {children}
      </Pad>
      <Fill />
      <Baseline left={left} right={right} />
    </>
  );
}

// 심사 중인 사진은 공개 주소가 없으므로, 로그인 토큰과 함께 받아 이 화면에서만 보여 줍니다.
function SubmissionImage({ id, alt }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let objectUrl;
    let alive = true;
    spineAPI
      .image(id)
      .then((blob) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  if (failed || !url)
    return (
      <span
        role="img"
        aria-label={failed ? "사진을 불러오지 못했습니다" : "사진을 불러오는 중"}
        style={{ display: "block", width: SPINE.width, height: SPINE.height, background: "var(--plate)" }}
      />
    );
  return <img src={url} alt={alt} style={{ display: "block", height: SPINE.height, maxWidth: 130, objectFit: "contain" }} />;
}

function SpineTab() {
  const queryClient = useQueryClient();
  const fail = useFail();
  // 기본은 심사 대기. 아래 줄의 링크로 처리한 제보(승인·반려)를 볼 수 있습니다.
  const [done, setDone] = useState(false);
  const pending = useQuery({ queryKey: ["admin-spines", "pending"], queryFn: () => spineAPI.list("pending") });
  const approved = useQuery({ queryKey: ["admin-spines", "approved"], queryFn: () => spineAPI.list("approved") });
  const rejected = useQuery({ queryKey: ["admin-spines", "rejected"], queryFn: () => spineAPI.list("rejected") });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-spines"] });
  const approve = useMutation({
    mutationFn: (id) => spineAPI.approve(id),
    onSuccess: (book) => {
      toast.success(`'${book.title}'의 책등 사진을 승인했습니다. 이제 모든 책장에 이 사진으로 보입니다.`);
      refresh();
      queryClient.invalidateQueries({ queryKey: ["shelf"] });
    },
    onError: fail,
  });
  const reject = useMutation({
    mutationFn: ({ id, reason }) => spineAPI.reject(id, reason),
    onSuccess: () => {
      toast.success("제보를 반려했습니다.");
      refresh();
    },
    onError: fail,
  });
  const askReject = (item) => {
    const reason = window.prompt(`'${item.book.title}' 제보를 반려합니다. 제보한 회원에게 보일 사유를 적어 주세요.`, "");
    if (reason !== null) reject.mutate({ id: item.id, reason: reason.trim() });
  };
  const busy = approve.isPending || reject.isPending;
  const processed = [...(approved.data ?? []), ...(rejected.data ?? [])].sort(
    (first, second) => new Date(second.createdAt) - new Date(first.createdAt),
  );
  const list = done ? processed : (pending.data ?? []);
  const query = done ? (approved.isPending || approved.isError ? approved : rejected) : pending;

  return (
    <TabBody
      label={done ? "처리한 제보" : "심사 대기 중인 제보"}
      left="승인하면 그 책은 모든 책장에서 실제 책등 사진으로 바뀝니다"
      right={
        <TextButton type="button" style={{ fontSize: size.label }} onClick={() => setDone(!done)}>
          {done ? "← 심사 대기 중인 제보" : `처리한 제보 ${processed.length}건 →`}
        </TextButton>
      }
    >
      <Status query={query} empty={!list.length} emptyText={done ? "처리한 제보가 없습니다." : "심사를 기다리는 제보가 없습니다."} />
      <Cards>
        {list.map((item) => (
          <article key={item.id}>
            <Compare>
              <figure>
                <Spine
                  as="span"
                  book={{ ...item.book, hasSpine: false }}
                  layout={{ ...SPINE, fontSize: 20, ink: inkOn(item.book.color) }}
                  aria-label={`${item.book.title}의 만든 책등`}
                />
                <figcaption>지금</figcaption>
              </figure>
              <figure>
                <SubmissionImage id={item.id} alt={`${item.book.title} 책등 사진 제보`} />
                <figcaption>제보된 사진</figcaption>
              </figure>
            </Compare>
            <Stack $gap={2} style={{ marginTop: 24 }}>
              <strong style={{ fontSize: 17, marginBottom: 6 }}>
                <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
              </strong>
              <Muted $small>{[item.book.author, item.book.publisher].filter(Boolean).join(" · ")}</Muted>
              <Muted $small>
                제보 {item.submitterName} · {day(item.createdAt)} · {item.widthPx}×{item.heightPx}px
              </Muted>
            </Stack>
            {item.status === "pending" ? (
              <Actions style={{ marginTop: 20, gap: 8 }}>
                <Button type="button" $primary disabled={busy} onClick={() => approve.mutate(item.id)}>
                  승인
                </Button>
                <Button type="button" disabled={busy} onClick={() => askReject(item)}>
                  반려
                </Button>
              </Actions>
            ) : (
              <p style={{ marginTop: 16, fontSize: size.small }}>
                <strong>{item.status === "approved" ? "승인" : "반려"}</strong>
                {item.status === "rejected" && ` · 사유: ${item.rejectReason || "(없음)"}`}
              </p>
            )}
          </article>
        ))}
      </Cards>
    </TabBody>
  );
}

// 글 한 편을 그 자리에서 고치는 작은 편집기(감상평, 추천 메모가 함께 씁니다).
function EditableText({ value, maxLength, saving, onSave, onDelete, deleteLabel = "삭제" }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing)
    return (
      <>
        <Body>{value}</Body>
        <Actions style={{ marginTop: 8, gap: 18 }}>
          <TextButton
            type="button"
            $ink
            onClick={() => {
              setDraft(value);
              setEditing(true);
            }}
          >
            수정
          </TextButton>
          <TextButton type="button" onClick={onDelete}>
            {deleteLabel}
          </TextButton>
        </Actions>
      </>
    );
  return (
    <Stack $gap={10}>
      <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={maxLength} aria-label="내용 수정" />
      <Actions style={{ gap: 16 }}>
        <Button
          type="button"
          $primary
          disabled={saving || !draft.trim()}
          onClick={() => onSave(draft.trim()).then(() => setEditing(false), () => undefined)}
        >
          저장
        </Button>
        <TextButton type="button" onClick={() => setEditing(false)}>
          그만두기
        </TextButton>
      </Actions>
    </Stack>
  );
}

function ReviewTab() {
  const queryClient = useQueryClient();
  const fail = useFail();
  const { data, isPending, isError, error } = useQuery({ queryKey: ["admin-reviews"], queryFn: reviewAPI.recent });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-reviews"] });
    queryClient.invalidateQueries({ queryKey: ["reviews"] });
    queryClient.invalidateQueries({ queryKey: ["popular-reviews"] });
  };
  const update = useMutation({ mutationFn: ({ id, body }) => reviewAPI.update(id, { body }), onSuccess: refresh, onError: fail });
  const remove = useMutation({ mutationFn: (id) => reviewAPI.remove(id), onSuccess: refresh, onError: fail });
  const query = { isPending, isError, error };
  return (
    <TabBody label="감상평" left="최근 감상평 100편까지 보입니다">
      <Status query={query} empty={data?.length === 0} emptyText="감상평이 없습니다." />
      <Rows style={{ maxWidth: 860 }}>
        {data?.map((review) => (
          <Row key={review.id} style={{ display: "block", padding: "18px 0" }}>
            <Muted $small style={{ display: "block", marginBottom: 6 }}>
              <Link to={`/book/${review.bookId}`} style={{ color: "var(--ink)", fontWeight: 700 }}>
                {review.book?.title ?? "책 보기"}
              </Link>{" "}
              · {review.authorName} · {day(review.createdAt)} · 좋아요 {review.likeCount}
            </Muted>
            <EditableText
              value={review.body}
              maxLength={3000}
              saving={update.isPending}
              onSave={(body) => update.mutateAsync({ id: review.id, body })}
              onDelete={() => window.confirm("이 감상평을 지울까요?") && remove.mutate(review.id)}
            />
          </Row>
        ))}
      </Rows>
    </TabBody>
  );
}

function MemoTab() {
  const queryClient = useQueryClient();
  const fail = useFail();
  const { data, isPending, isError, error } = useQuery({ queryKey: ["admin-memos"], queryFn: recommendationAPI.all });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-memos"] });
  const update = useMutation({ mutationFn: ({ id, memo }) => recommendationAPI.updateMemo(id, memo), onSuccess: refresh, onError: fail });
  const remove = useMutation({ mutationFn: (id) => recommendationAPI.remove(id), onSuccess: refresh, onError: fail });
  const STATE = { pending: "기다리는 중", shelved: "꽂힘", returned: "돌려보냄" };
  const query = { isPending, isError, error };
  return (
    <TabBody label="추천 메모" left="회원끼리 주고받은 추천 메모입니다. 부적절한 메모를 고치거나 추천을 지울 수 있습니다">
      <Status query={query} empty={data?.length === 0} emptyText="추천이 없습니다." />
      <Rows style={{ maxWidth: 860 }}>
        {data?.map((item) => (
          <Row key={item.id} style={{ display: "block", padding: "18px 0" }}>
            <Muted $small style={{ display: "block", marginBottom: 6 }}>
              <Link to={`/book/${item.book.id}`} style={{ color: "var(--ink)", fontWeight: 700 }}>
                {item.book.title}
              </Link>{" "}
              · {item.recommenderName} → {item.ownerName} · {STATE[item.status]} · {day(item.createdAt)}
            </Muted>
            <EditableText
              value={item.memo}
              maxLength={200}
              saving={update.isPending}
              onSave={(memo) => update.mutateAsync({ id: item.id, memo })}
              onDelete={() => window.confirm("이 추천을 지울까요?") && remove.mutate(item.id)}
            />
          </Row>
        ))}
      </Rows>
    </TabBody>
  );
}

function BookTab() {
  const queryClient = useQueryClient();
  const fail = useFail();
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null);
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["admin-books", q],
    queryFn: () => bookAPI.list({ q: q || undefined, sort: "recent", limit: 60 }),
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-books"] });
    queryClient.invalidateQueries({ queryKey: ["books"] });
    queryClient.invalidateQueries({ queryKey: ["book"] });
  };
  const update = useMutation({
    mutationFn: ({ id, ...payload }) => bookAPI.update(id, payload),
    onSuccess: () => {
      toast.success("책 정보를 고쳤습니다.");
      setEditing(null);
      refresh();
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id) => bookAPI.remove(id),
    onSuccess: () => {
      toast.success("책을 지웠습니다.");
      refresh();
    },
    onError: fail,
  });
  const query = { isPending, isError, error };
  return (
    <TabBody label="책" left="책을 지우면 그 책을 꽂은 책장과 감상평에서도 함께 사라집니다">
      <Actions
        as="form"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQ(draft.trim());
        }}
        style={{ maxWidth: 520, marginBottom: 20, flexWrap: "nowrap", alignItems: "flex-end", gap: 20 }}
      >
        <label className="sr-only" htmlFor="admin-book-q">
          제목이나 저자
        </label>
        <Input id="admin-book-q" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="제목이나 저자" maxLength={60} />
        <Button type="submit" $primary>
          찾기
        </Button>
      </Actions>
      <Status query={query} empty={data?.items.length === 0} emptyText="맞는 책이 없습니다." />
      <Rows style={{ maxWidth: 980 }}>
        {data?.items.map((book) =>
          editing?.id === book.id ? (
            <Row key={book.id}>
              <Stack
                as="form"
                $gap={14}
                style={{ width: "min(100%, 520px)", padding: "10px 0" }}
                onSubmit={(event) => {
                  event.preventDefault();
                  update.mutate({
                    id: book.id,
                    title: editing.title,
                    author: editing.author,
                    publisher: editing.publisher,
                    pageCount: editing.pageCount === "" ? null : Number(editing.pageCount),
                    color: editing.color,
                  });
                }}
              >
                {[
                  ["title", "제목"],
                  ["author", "저자"],
                  ["publisher", "출판사"],
                  ["pageCount", "쪽수"],
                ].map(([field, text]) => (
                  <Field key={field}>
                    {text}
                    <Input
                      value={editing[field]}
                      inputMode={field === "pageCount" ? "numeric" : undefined}
                      onChange={(event) => setEditing({ ...editing, [field]: event.target.value })}
                    />
                  </Field>
                ))}
                <Field style={{ gridAutoFlow: "column", justifyContent: "start", alignItems: "center", gap: 12 }}>
                  책등 색
                  <input type="color" value={editing.color} onChange={(event) => setEditing({ ...editing, color: event.target.value })} />
                </Field>
                <Actions style={{ gap: 16 }}>
                  <Button type="submit" $primary disabled={update.isPending}>
                    저장
                  </Button>
                  <TextButton type="button" onClick={() => setEditing(null)}>
                    그만두기
                  </TextButton>
                </Actions>
              </Stack>
            </Row>
          ) : (
            <Row key={book.id}>
              <i style={{ flex: "none", width: 10, height: 34, background: book.color }} />
              <RowMain>
                <strong>
                  <Link to={`/book/${book.id}`}>{book.title}</Link>
                </strong>
                <span>
                  {[book.author, book.publisher, book.pageCount ? `${book.pageCount}쪽` : null].filter(Boolean).join(" · ")} ·{" "}
                  {book.shelfCount}명이 꽂음 · 책등 사진 {book.hasSpine ? "있음" : "없음"}
                </span>
              </RowMain>
              <TextButton
                type="button"
                $ink
                onClick={() =>
                  setEditing({
                    id: book.id,
                    title: book.title,
                    author: book.author,
                    publisher: book.publisher,
                    pageCount: book.pageCount ?? "",
                    color: book.color,
                  })
                }
              >
                수정
              </TextButton>
              <TextButton
                type="button"
                onClick={() =>
                  window.confirm(
                    `'${book.title}'을(를) 지울까요?\n이 책을 꽂은 ${book.shelfCount}명의 책장에서 사라지고, 감상평 ${book.reviewCount}편도 함께 지워집니다.`,
                  ) && remove.mutate(book.id)
                }
              >
                삭제
              </TextButton>
            </Row>
          ),
        )}
      </Rows>
    </TabBody>
  );
}

function UserTab() {
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const fail = useFail();
  const { data, isPending, isError, error } = useQuery({ queryKey: ["admin-users"], queryFn: authAPIService.getAllUsers });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  const changeType = useMutation({
    mutationFn: ({ id, userType }) => authAPIService.changeUserType(id, userType),
    onSuccess: () => {
      toast.success("역할을 바꿨습니다.");
      refresh();
    },
    onError: fail,
  });
  const setActive = useMutation({
    mutationFn: ({ id, isActive }) => authAPIService.setUserActive(id, isActive),
    onSuccess: (_result, { isActive }) => {
      toast.success(isActive ? "정지를 풀었습니다." : "계정을 정지했습니다.");
      refresh();
    },
    onError: fail,
  });
  const users = data?.data?.users ?? [];
  const query = { isPending, isError, error };
  return (
    <TabBody label="회원" left="정지한 회원은 로그인할 수 없고 책장도 보이지 않습니다">
      <Status query={query} empty={!isPending && !isError && !users.length} emptyText="회원이 없습니다." />
      <Rows style={{ maxWidth: 980 }}>
        {users.map((user) => (
          <Row key={user.id} style={{ flexWrap: "wrap" }}>
            <RowMain>
              <strong>
                {user.name}
                {user.userType === "admin" && " · 관리자"}
                {!user.isActive && " · 정지됨"}
              </strong>
              <span>
                {user.email || "(이메일 없음)"} · {PROVIDER[user.provider] ?? user.provider} 로그인 · {day(user.createdAt)} 가입
              </span>
            </RowMain>
            {user.isActive && (
              <TextButton
                type="button"
                $ink
                disabled={changeType.isPending}
                onClick={() =>
                  window.confirm(
                    user.userType === "admin"
                      ? `${user.name} 님의 관리자 권한을 해제할까요?`
                      : `${user.name} 님을 관리자로 지정할까요?`,
                  ) && changeType.mutate({ id: user.id, userType: user.userType === "admin" ? "user" : "admin" })
                }
              >
                {user.userType === "admin" ? "관리자 해제" : "관리자로 지정"}
              </TextButton>
            )}
            {user.id !== me.id && (
              <TextButton
                type="button"
                disabled={setActive.isPending}
                onClick={() =>
                  window.confirm(user.isActive ? `${user.name} 님의 계정을 정지할까요?` : `${user.name} 님의 정지를 풀까요?`) &&
                  setActive.mutate({ id: user.id, isActive: !user.isActive })
                }
              >
                {user.isActive ? "계정 정지" : "정지 풀기"}
              </TextButton>
            )}
          </Row>
        ))}
      </Rows>
    </TabBody>
  );
}
