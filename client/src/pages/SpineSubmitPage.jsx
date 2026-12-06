import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { bookAPI, messageOf, shelfAPI, spineAPI } from "../services/api";
import theme from "../styles/theme";
import BookVisual, { Beside, Standing } from "../components/BookVisual";
import {
  Actions,
  Baseline,
  Button,
  ErrorText,
  Fill,
  Heading,
  Label,
  Muted,
  Notice,
  Row,
  Rows,
  Screen,
  Strip,
  TextButton,
  Title,
  mobile,
} from "../components/ui";
import { metaLine } from "../utils/spine";
import usePageTitle from "../utils/usePageTitle";

// 책등 사진 제보: 예스24에 책등 사진이 없는 책을 꽂아 둔 회원이 직접 찍은 사진을 올립니다.
// 관리자가 승인하면 모든 사람의 책장에서 이 책이 실제 책등으로 바뀝니다.
// 왼쪽: 책 이름과, 그 바로 아래 선반 선 위에 선 책. 오른쪽: 사진 올리기(책 이름과 같은 윗선에서 시작).
// 책 상세와 같이 선반 선을 화면 아래에 고정하지 않고 책 바로 아래에 긋습니다.
const Body = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 520px);
  column-gap: 64px;
  padding: 30px calc(var(--side) + 112px) 0 var(--side);
  overflow-x: clip;
  ${mobile} {
    display: block;
    padding: 16px var(--side) 0;
    & > * + * {
      margin-top: 30px;
    }
  }
`;
const Left = styled.div`
  display: flex;
  flex-direction: column;
  align-self: start;
  gap: 32px;
`;
// 사진 올리기 열. 책보다 길어지면 선반 선을 지나 아래로 이어집니다(선은 이 열의 조금 앞에서 끝납니다).
const FormColumn = styled(Beside)`
  --over-left: 32px;
`;
// 사진을 고르는 자리(점선 상자). 누르면 파일을 고릅니다.
const DropBox = styled.button`
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 270px;
  margin: 34px 0 24px;
  padding: 12px;
  border: 1px dashed var(--muted);
  background: none;
  img {
    max-height: 240px;
    max-width: 120px;
    object-fit: contain;
  }
  small {
    position: absolute;
    left: 16px;
    bottom: 12px;
    font-size: ${theme.size.label}px;
    color: var(--muted);
  }
`;
const STATE = {
  pending: () => "확인 기다리는 중",
  approved: () => "승인됨 · 책등이 바뀌었습니다",
  rejected: (item) => `반려됨 · ${item.rejectReason || "사유가 적혀 있지 않습니다"}`,
};
const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`);

export default function SpineSubmitPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const book = useQuery({ queryKey: ["book", id], queryFn: () => bookAPI.get(id), retry: false });
  usePageTitle(book.data?.title ? `${book.data.title} 책등 사진 제보` : "책등 사진 제보");
  const shelf = useQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine });
  const mine = useQuery({ queryKey: ["spines-mine"], queryFn: spineAPI.mine });
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const upload = useMutation({
    mutationFn: () => spineAPI.upload(Number(id), file),
    onSuccess: () => {
      toast.success("사진을 보냈습니다. 관리자가 확인하면 모든 책장에서 이 책등으로 보입니다.");
      setFile(null);
      setPreview(null);
      queryClient.invalidateQueries({ queryKey: ["spines-mine"] });
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const cancel = useMutation({
    mutationFn: (submissionId) => spineAPI.remove(submissionId),
    onSuccess: () => {
      toast.success("제보를 취소했습니다.");
      queryClient.invalidateQueries({ queryKey: ["spines-mine"] });
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const choose = (event) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) {
      toast.error("JPG, PNG, WEBP 사진만 올릴 수 있습니다.");
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      toast.error("사진은 5MB까지 올릴 수 있습니다.");
      return;
    }
    setFile(picked);
  };

  if (book.isPending || book.isError)
    return (
      <Screen>
        <Notice as="div" role={book.isError ? "alert" : "status"}>
          {book.isError ? <ErrorText>{messageOf(book.error)}</ErrorText> : "책 정보를 가져오는 중..."}
        </Notice>
        <Fill />
        <Baseline />
      </Screen>
    );
  const data = book.data;
  const onMyShelf = shelf.data?.some((item) => item.book.id === data.id);
  const waiting = mine.data?.find((entry) => entry.book.id === data.id && entry.status === "pending");
  const blocked = data.hasSpine
    ? "이 책은 이미 실제 책등 사진으로 보입니다."
    : shelf.data && !onMyShelf
      ? "내 책장에 꽂은 책에만 사진을 올릴 수 있습니다."
      : waiting
        ? "보낸 사진을 관리자가 확인하고 있습니다."
        : null;

  return (
    <Screen>
      <Body>
        <Left>
          <div>
            <Label style={{ marginBottom: 8 }}>{data.hasSpine ? "책등 사진이 있는 책" : "책등 사진이 없는 책"}</Label>
            <Title>{data.title}</Title>
            <Muted $small style={{ display: "block", marginTop: 22 }}>
              {metaLine(data, [data.publishedOn?.slice(0, 4)])}
            </Muted>
          </div>
          <Standing>
            <BookVisual book={data} plain={!data.hasSpine} />
          </Standing>
        </Left>
        <FormColumn as="section" aria-labelledby="spine-title">
          <Heading id="spine-title">책등 사진 올리기</Heading>
          <p style={{ marginTop: 16, fontSize: theme.size.text, lineHeight: 1.75 }}>
            가지고 있는 책의 책등을 정면에서 찍어 올려 주세요. 관리자가 확인하면 모든 사람의 책장에서 이 책이 실제 책등으로
            바뀝니다. JPG, PNG, WEBP · 5MB까지
          </p>
          {blocked ? (
            <Notice style={{ padding: "34px 0 24px" }}>{blocked}</Notice>
          ) : (
            <>
              <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} hidden />
              <DropBox type="button" onClick={() => input.current?.click()} aria-label="올릴 사진 고르기">
                {preview ? <img src={preview} alt="올릴 책등 사진 미리 보기" /> : <Muted>여기를 눌러 사진을 고릅니다</Muted>}
                {file && (
                  <small>
                    {file.name} · {sizeText(file.size)}
                  </small>
                )}
              </DropBox>
              <Actions style={{ gap: 16 }}>
                <Button type="button" $primary disabled={!file || upload.isPending} onClick={() => upload.mutate()}>
                  {upload.isPending ? "보내는 중..." : "제보 보내기"}
                </Button>
                {file && (
                  <TextButton type="button" onClick={() => input.current?.click()}>
                    다른 사진 고르기
                  </TextButton>
                )}
              </Actions>
            </>
          )}
          {mine.data?.length > 0 && (
            <>
              <Label style={{ margin: "44px 0 8px" }}>내 제보 {mine.data.length}</Label>
              <Rows>
                {mine.data.map((entry) => (
                  <Row key={entry.id} style={{ padding: "5px 0", justifyContent: "space-between" }}>
                    <strong style={{ fontSize: theme.size.text }}>
                      <Link to={`/book/${entry.book.id}`}>{entry.book.title}</Link>
                    </strong>
                    <span style={{ fontSize: theme.size.small, textAlign: "right" }}>
                      {STATE[entry.status](entry)}
                      {entry.status === "pending" && (
                        <>
                          {" · "}
                          <TextButton type="button" disabled={cancel.isPending} onClick={() => window.confirm("이 제보를 취소할까요?") && cancel.mutate(entry.id)}>
                            취소
                          </TextButton>
                        </>
                      )}
                    </span>
                  </Row>
                ))}
              </Rows>
            </>
          )}
        </FormColumn>
      </Body>
      <Strip right={<Link to={`/book/${data.id}`}>책으로 돌아가기 →</Link>} />
    </Screen>
  );
}
