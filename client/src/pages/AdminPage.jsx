import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { authAPIService } from "../services/authApi";
import { bookAPI, messageOf, recommendationAPI, reviewAPI, spineAPI } from "../services/api";
import { Button, Display, ErrorText, Eyebrow, Input, Notice, Page, Tab, Tabs, TextButton, Textarea } from "../components/ui";

// 관리자 화면: 책등 제보(승인·반려) / 감상평 / 추천 메모 / 책 / 회원.
// 여기서 보이는 버튼과 관계없이, 실제 권한은 서버(관리자 확인)와 DB(RLS 정책)가 다시 확인합니다.

const TABS = [
  ["spines", "책등 제보"],
  ["reviews", "감상평"],
  ["memos", "추천 메모"],
  ["books", "책"],
  ["users", "회원"],
];
const List = styled.ul`
  list-style: none;
  margin: 18px 0 0;
  padding: 0;
  border-top: 1.5px solid var(--ink);
`;
const Item = styled.li`
  padding: 16px 0;
  border-bottom: 1px solid var(--hair);
  font-size: 14px;
`;
const Line = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 16px;
`;
const Muted = styled.span`
  color: var(--muted);
  font-size: 13px;
`;
const useFail = () => (error) => toast.error(messageOf(error));
const day = (value) => new Date(value).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

export default function AdminPage() {
  const [tab, setTab] = useState("spines");
  return (
    <Page>
      <Eyebrow>관리자</Eyebrow>
      <Display style={{ fontSize: "clamp(30px, 5vw, 60px)" }}>관리</Display>
      <Tabs role="group" aria-label="관리 항목" style={{ marginTop: 24 }}>
        {TABS.map(([value, text]) => (
          <Tab key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>
            {text}
          </Tab>
        ))}
      </Tabs>
      {tab === "spines" && <SpineTab />}
      {tab === "reviews" && <ReviewTab />}
      {tab === "memos" && <MemoTab />}
      {tab === "books" && <BookTab />}
      {tab === "users" && <UserTab />}
    </Page>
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
  if (failed) return <Muted>사진을 불러오지 못했습니다.</Muted>;
  if (!url) return <Muted>사진을 불러오는 중...</Muted>;
  return <img src={url} alt={alt} style={{ height: 420, maxWidth: 160, objectFit: "contain", background: "#fff" }} />;
}

function SpineTab() {
  const queryClient = useQueryClient();
  const fail = useFail();
  const [status, setStatus] = useState("pending");
  const [reasons, setReasons] = useState({});
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["admin-spines", status],
    queryFn: () => spineAPI.list(status),
  });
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

  return (
    <section style={{ marginTop: 28 }}>
      <Tabs role="group" aria-label="제보 상태">
        {[
          ["pending", "심사 대기"],
          ["approved", "승인"],
          ["rejected", "반려"],
        ].map(([value, text]) => (
          <Tab key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>
            {text}
          </Tab>
        ))}
      </Tabs>
      {isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {data?.length === 0 && <Notice style={{ paddingLeft: 0 }}>이 상태의 제보가 없습니다.</Notice>}
      {data?.length > 0 && (
        <List>
          {data.map((item) => (
            <Item key={item.id} style={{ display: "flex", flexWrap: "wrap", gap: "16px 32px", alignItems: "flex-end" }}>
              <SubmissionImage id={item.id} alt={`${item.book.title} 책등 사진 제보`} />
              <div style={{ flex: "1 1 280px", display: "grid", gap: 8 }}>
                <strong style={{ fontFamily: "var(--serif)", fontSize: 20 }}>
                  <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
                </strong>
                <Muted>
                  {item.book.author} · {item.submitterName} 님이 {day(item.createdAt)}에 올림 · {item.widthPx}×{item.heightPx}px
                </Muted>
                {item.status === "rejected" && <span>반려 사유: {item.rejectReason || "(없음)"}</span>}
                {item.status === "pending" && (
                  <>
                    <label className="sr-only" htmlFor={`reason-${item.id}`}>
                      반려 사유
                    </label>
                    <Input
                      id={`reason-${item.id}`}
                      value={reasons[item.id] ?? ""}
                      onChange={(event) => setReasons({ ...reasons, [item.id]: event.target.value })}
                      placeholder="반려할 때는 사유를 적어 주세요 (예: 책등이 아닌 사진)"
                      maxLength={500}
                    />
                    <Line>
                      <Button type="button" $solid disabled={approve.isPending || reject.isPending} onClick={() => approve.mutate(item.id)}>
                        승인
                      </Button>
                      <Button
                        type="button"
                        disabled={approve.isPending || reject.isPending}
                        onClick={() => reject.mutate({ id: item.id, reason: reasons[item.id] ?? "" })}
                      >
                        반려
                      </Button>
                    </Line>
                  </>
                )}
              </div>
            </Item>
          ))}
        </List>
      )}
    </section>
  );
}

// 글 한 편을 그 자리에서 고치는 작은 편집기(감상평, 추천 메모가 함께 씁니다).
function EditableText({ value, maxLength, saving, onSave, onDelete, deleteLabel = "삭제" }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing)
    return (
      <>
        <p style={{ whiteSpace: "pre-wrap", fontFamily: "var(--serif)", fontSize: 16, lineHeight: 1.7 }}>{value}</p>
        <Line style={{ marginTop: 6 }}>
          <TextButton
            type="button"
            onClick={() => {
              setDraft(value);
              setEditing(true);
            }}
          >
            수정
          </TextButton>
          <TextButton type="button" $muted onClick={onDelete}>
            {deleteLabel}
          </TextButton>
        </Line>
      </>
    );
  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 720 }}>
      <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={maxLength} aria-label="내용 수정" />
      <Line>
        <Button
          type="button"
          $solid
          disabled={saving || !draft.trim()}
          onClick={() => onSave(draft.trim()).then(() => setEditing(false), () => undefined)}
        >
          저장
        </Button>
        <TextButton type="button" $muted onClick={() => setEditing(false)}>
          그만두기
        </TextButton>
      </Line>
    </div>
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
  return (
    <section style={{ marginTop: 28 }}>
      <Muted>최근 감상평 100편까지 보입니다.</Muted>
      {isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {data?.length === 0 && <Notice style={{ paddingLeft: 0 }}>감상평이 없습니다.</Notice>}
      {data?.length > 0 && (
        <List>
          {data.map((review) => (
            <Item key={review.id}>
              <Line style={{ marginBottom: 6 }}>
                <strong>{review.authorName}</strong>
                <Link to={`/book/${review.bookId}`}>{review.book?.title ?? "책 보기"}</Link>
                <Muted>
                  {day(review.createdAt)} · 좋아요 {review.likeCount}
                </Muted>
              </Line>
              <EditableText
                value={review.body}
                maxLength={3000}
                saving={update.isPending}
                onSave={(body) => update.mutateAsync({ id: review.id, body })}
                onDelete={() => window.confirm("이 감상평을 지울까요?") && remove.mutate(review.id)}
              />
            </Item>
          ))}
        </List>
      )}
    </section>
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
  return (
    <section style={{ marginTop: 28 }}>
      <Muted>회원끼리 주고받은 추천 메모입니다. 부적절한 메모를 고치거나 추천을 지울 수 있습니다.</Muted>
      {isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {data?.length === 0 && <Notice style={{ paddingLeft: 0 }}>추천이 없습니다.</Notice>}
      {data?.length > 0 && (
        <List>
          {data.map((item) => (
            <Item key={item.id}>
              <Line style={{ marginBottom: 6 }}>
                <strong>
                  {item.recommenderName} → {item.ownerName}
                </strong>
                <Link to={`/book/${item.book.id}`}>{item.book.title}</Link>
                <Muted>
                  {STATE[item.status]} · {day(item.createdAt)}
                </Muted>
              </Line>
              <EditableText
                value={item.memo}
                maxLength={200}
                saving={update.isPending}
                onSave={(memo) => update.mutateAsync({ id: item.id, memo })}
                onDelete={() => window.confirm("이 추천을 지울까요?") && remove.mutate(item.id)}
              />
            </Item>
          ))}
        </List>
      )}
    </section>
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
  return (
    <section style={{ marginTop: 28 }}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQ(draft.trim());
        }}
        style={{ display: "flex", gap: 12, alignItems: "flex-end", maxWidth: 560 }}
      >
        <div style={{ flex: 1 }}>
          <label className="sr-only" htmlFor="admin-book-q">
            제목이나 저자
          </label>
          <Input id="admin-book-q" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="제목이나 저자" maxLength={60} />
        </div>
        <Button type="submit">찾기</Button>
      </form>
      {isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {data?.items.length === 0 && <Notice style={{ paddingLeft: 0 }}>맞는 책이 없습니다.</Notice>}
      {data?.items.length > 0 && (
        <List>
          {data.items.map((book) =>
            editing?.id === book.id ? (
              <Item key={book.id}>
                <form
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
                  style={{ display: "grid", gap: 10, maxWidth: 640 }}
                >
                  {[
                    ["title", "제목"],
                    ["author", "저자"],
                    ["publisher", "출판사"],
                    ["pageCount", "쪽수"],
                  ].map(([field, text]) => (
                    <label key={field} style={{ display: "grid", gap: 2, fontSize: 12.5, fontWeight: 700 }}>
                      {text}
                      <Input
                        value={editing[field]}
                        inputMode={field === "pageCount" ? "numeric" : undefined}
                        onChange={(event) => setEditing({ ...editing, [field]: event.target.value })}
                      />
                    </label>
                  ))}
                  <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 12.5, fontWeight: 700 }}>
                    책등 색
                    <input type="color" value={editing.color} onChange={(event) => setEditing({ ...editing, color: event.target.value })} />
                  </label>
                  <Line>
                    <Button type="submit" $solid disabled={update.isPending}>
                      저장
                    </Button>
                    <TextButton type="button" $muted onClick={() => setEditing(null)}>
                      그만두기
                    </TextButton>
                  </Line>
                </form>
              </Item>
            ) : (
              <Item key={book.id}>
                <Line>
                  <i style={{ width: 12, height: 24, background: book.color, display: "inline-block", alignSelf: "center" }} />
                  <strong>
                    <Link to={`/book/${book.id}`}>{book.title}</Link>
                  </strong>
                  <Muted>
                    {[book.author, book.publisher, book.pageCount ? `${book.pageCount}쪽` : null].filter(Boolean).join(" · ")} ·{" "}
                    {book.shelfCount}명이 꽂음 · 책등 사진 {book.hasSpine ? "있음" : "없음"}
                  </Muted>
                  <TextButton
                    type="button"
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
                    $muted
                    onClick={() =>
                      window.confirm(
                        `'${book.title}'을(를) 지울까요?\n이 책을 꽂은 ${book.shelfCount}명의 책장에서 사라지고, 감상평 ${book.reviewCount}편도 함께 지워집니다.`,
                      ) && remove.mutate(book.id)
                    }
                  >
                    삭제
                  </TextButton>
                </Line>
              </Item>
            ),
          )}
        </List>
      )}
    </section>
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
  const PROVIDER = { email: "이메일", google: "Google", "custom:naver": "네이버" };
  return (
    <section style={{ marginTop: 28 }}>
      {isPending && <Notice style={{ paddingLeft: 0 }}>가져오는 중...</Notice>}
      {isError && <ErrorText role="alert">{messageOf(error)}</ErrorText>}
      {users.length > 0 && (
        <List>
          {users.map((user) => (
            <Item key={user.id}>
              <Line>
                <strong>{user.name}</strong>
                <Muted>
                  {user.email || "(이메일 없음)"} · {PROVIDER[user.provider] ?? user.provider} 로그인 · {day(user.createdAt)} 가입
                </Muted>
                <span>{user.userType === "admin" ? "관리자" : "회원"}</span>
                {!user.isActive && <strong style={{ color: "var(--warn)" }}>정지됨</strong>}
                {user.isActive && (
                  <TextButton
                    type="button"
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
                    $muted
                    disabled={setActive.isPending}
                    onClick={() =>
                      window.confirm(user.isActive ? `${user.name} 님의 계정을 정지할까요?` : `${user.name} 님의 정지를 풀까요?`) &&
                      setActive.mutate({ id: user.id, isActive: !user.isActive })
                    }
                  >
                    {user.isActive ? "계정 정지" : "정지 풀기"}
                  </TextButton>
                )}
              </Line>
            </Item>
          ))}
        </List>
      )}
    </section>
  );
}
