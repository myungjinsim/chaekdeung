import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { bookAPI } from "../../services/api";
import { Actions, Button, Field, Input, Row, RowMain, Rows, Stack, TextButton } from "../../components/ui";
import { Status, TabBody, useFail } from "./parts";

// 책 탭: 공용 책 목록의 정보를 고치거나 책을 지웁니다.
export default function BookTab() {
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
