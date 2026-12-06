import React, { useState } from "react";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import theme from "../styles/theme";
import { messageOf } from "../services/api";
import { Button, ErrorText, Input, Label, Muted, Quote, Stack, TextButton, Textarea } from "./ui";

// 책 상세의 문장 부분입니다.
//   MyQuotes   : 가운데 열의 '문장' 탭 — 문장 남기기 + 내가 모은 문장
//   BookQuotes : 오른쪽 열의 '문장' 탭 — 이 책에서 모인 문장(누구나 읽음)
// 인용문은 감상평·추천 메모와 같은 모양(왼쪽 2px 선 + 바탕체)을 쓰고, 크기만 자리마다 다릅니다.
const { quote: Q, size } = theme;
const dateOf = (value) => new Date(value).toLocaleDateString("ko-KR");
const sized = ({ size: fontSize, line }) => ({ fontSize, lineHeight: `${line}px` });

const FormRow = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
`;
const PageField = styled.label`
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: ${size.label}px;
  color: var(--muted);
`;
const Items = styled.ul`
  li {
    padding: 20px 0;
    border-bottom: 1px solid var(--hairline);
  }
  li:first-of-type {
    padding-top: 0;
  }
  blockquote {
    margin-bottom: 10px;
  }
`;

export function MyQuotes({ mine, create, remove }) {
  const [body, setBody] = useState("");
  const [page, setPage] = useState("");
  const submit = (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    const number = page.trim();
    if (number && (!/^\d+$/.test(number) || Number(number) < 1 || Number(number) > 9999)) {
      toast.error("쪽수는 1에서 9999 사이의 숫자로 적어 주세요. 모르면 비워 두어도 됩니다.");
      return;
    }
    create.mutate(
      { body: text, page: number ? Number(number) : null },
      {
        onSuccess: () => {
          setBody("");
          setPage("");
        },
      },
    );
  };
  return (
    <>
      <Stack as="form" $gap={12} onSubmit={submit}>
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={Q.max}
          aria-label="옮겨 적을 문장"
          placeholder="책에서 옮겨 적고 싶은 문장을 적어 주세요"
          style={{ minHeight: Q.box }}
        />
        <FormRow>
          <PageField>
            쪽
            <Input
              value={page}
              onChange={(event) => setPage(event.target.value)}
              inputMode="numeric"
              maxLength={4}
              aria-label="쪽수 (선택)"
              style={{ width: Q.pageWidth, padding: "4px 0 6px", textAlign: "center" }}
            />
            <span style={{ fontVariantNumeric: "tabular-nums" }}>
              {body.trim().length} / {Q.max}
            </span>
          </PageField>
          <Button type="submit" $primary disabled={!body.trim() || create.isPending}>
            {create.isPending ? "남기는 중..." : "문장 남기기"}
          </Button>
        </FormRow>
      </Stack>

      <Label style={{ margin: "34px 0 16px" }}>내가 모은 문장 {mine.length}</Label>
      {mine.length === 0 ? (
        <Muted>아직 이 책에서 모은 문장이 없습니다.</Muted>
      ) : (
        <Items>
          {mine.map((quote) => (
            <li key={quote.id}>
              <Quote style={sized(Q.mine)}>{quote.body}</Quote>
              <Muted $small>
                {quote.page ? `${quote.page}쪽 · ` : ""}
                {dateOf(quote.createdAt)} · 좋아요 {quote.likeCount}
                {" · "}
                <TextButton
                  type="button"
                  disabled={remove.isPending}
                  style={{ fontSize: size.label }}
                  onClick={() => window.confirm("이 문장을 지울까요?") && remove.mutate(quote.id)}
                >
                  지우기
                </TextButton>
              </Muted>
            </li>
          ))}
        </Items>
      )}
    </>
  );
}

export function BookQuotes({ quotes, likedSet, like, remove, userId, canLike, isAdmin, onNeedLogin }) {
  const [all, setAll] = useState(false);
  if (quotes.isPending) return <Muted role="status">문장을 가져오는 중...</Muted>;
  if (quotes.isError) return <ErrorText role="alert">{messageOf(quotes.error)}</ErrorText>;
  const list = quotes.data;
  if (!list.length) return <Muted>아직 이 책에서 모인 문장이 없습니다. 책을 꽂고 첫 문장을 남겨 보세요.</Muted>;
  const shown = all ? list : list.slice(0, Q.preview);
  return (
    <>
      <Label style={{ marginBottom: 20 }}>이 책에서 모인 문장</Label>
      <Items>
        {shown.map((quote) => {
          const own = quote.userId === userId;
          const on = likedSet.has(quote.id);
          return (
            <li key={quote.id}>
              <Quote style={sized(Q.book)}>{quote.body}</Quote>
              <Muted $small>
                {quote.authorName}
                {quote.page ? ` · ${quote.page}쪽` : ""}
                {" · "}
                <TextButton
                  type="button"
                  $ink={on}
                  aria-pressed={on}
                  disabled={own || like.isPending}
                  title={own ? "자기 문장에는 좋아요를 누를 수 없습니다" : on ? "좋아요 취소" : "좋아요"}
                  style={{ fontSize: size.label, fontWeight: on ? 700 : 400 }}
                  onClick={() => (canLike ? like.mutate({ id: quote.id, on: !on }) : onNeedLogin())}
                >
                  좋아요 {quote.likeCount}
                </TextButton>
                {!own && isAdmin && (
                  <>
                    {" · "}
                    <TextButton
                      type="button"
                      style={{ fontSize: size.label }}
                      onClick={() => window.confirm("관리자 권한으로 이 문장을 지울까요?") && remove.mutate(quote.id)}
                    >
                      관리자: 지우기
                    </TextButton>
                  </>
                )}
              </Muted>
            </li>
          );
        })}
      </Items>
      {list.length > Q.preview && !all && (
        <p style={{ marginTop: 16 }}>
          <TextButton type="button" onClick={() => setAll(true)}>
            모두 보기 → ({list.length})
          </TextButton>
        </p>
      )}
    </>
  );
}
