import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { spineAPI } from "../../services/api";
import theme from "../../styles/theme";
import { inkOn } from "../../utils/spine";
import Spine from "../../components/shelf/Spine";
import { Actions, Button, Muted, Stack, TextButton, mobile } from "../../components/ui";
import { Status, TabBody, day, useFail } from "./parts";

// 책등 제보 탭: 지금 보이는 "만든 책등"과 제보된 사진을 나란히 놓고 승인하거나 반려합니다.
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

export default function SpineTab() {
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
