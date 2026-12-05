import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { bookAPI, messageOf, reviewAPI, shelfAPI, spineAPI } from "../services/api";
import { Button, ErrorText, Eyebrow, Notice, Page, SectionTitle, Tab, Tabs, TextButton, Textarea } from "../components/ui";
import { STATUS_LABEL } from "../utils/spine";

// 책 상세: 책 정보 + 이 책에 모인 감상평(누구나 읽음).
// 회원은 여기서 책을 꽂고, 읽기 상태를 바꾸고, 감상평을 쓰고, 다른 사람의 감상평에 좋아요를 누릅니다.

const Top = styled.div`
  display: grid;
  grid-template-columns: minmax(160px, 280px) 1fr;
  gap: 32px 56px;
  align-items: start;
  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`;
const Cover = styled.img`
  width: 100%;
  max-width: 280px;
  display: block;
  background: var(--paper-deep);
  transition: filter 900ms ease;
  &[data-gray="true"] {
    filter: grayscale(1) contrast(0.92) brightness(1.04);
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
const Title = styled.h1`
  font-family: var(--serif);
  font-weight: 400;
  font-size: clamp(30px, 4.6vw, 58px);
  line-height: 1.14;
  letter-spacing: -0.02em;
`;
const Facts = styled.dl`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 20px;
  margin: 22px 0 0;
  font-size: 14.5px;
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
`;
const Block = styled.section`
  margin-top: 36px;
  padding-top: 20px;
  border-top: 1.5px solid var(--ink);
  max-width: 760px;
`;
const NoteLine = styled.p`
  margin-top: 12px;
  padding: 12px 14px;
  background: #f3e27c;
  color: #151515;
  font-size: 14px;
  white-space: pre-wrap;
`;
const Stars = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  button {
    padding: 2px;
    border: 0;
    background: none;
    font-size: 22px;
    line-height: 1;
    color: #b9b6ae;
  }
  button[aria-pressed="true"] {
    color: var(--ink);
  }
`;
const ReviewList = styled.ol`
  list-style: none;
  margin: 18px 0 0;
  padding: 0;
  border-top: 1.5px solid var(--ink);
  max-width: 860px;
`;
const ReviewItem = styled.li`
  padding: 22px 0;
  border-bottom: 1px solid var(--hair);
`;
const ReviewBody = styled.p`
  font-family: var(--serif);
  font-size: 17px;
  line-height: 1.75;
  white-space: pre-wrap;
`;
const ReviewMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  margin-top: 10px;
  font-size: 13px;
  color: var(--muted);
`;
const LikeButton = styled.button`
  padding: 3px 10px;
  border: 1.5px solid var(--ink);
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  &[aria-pressed="true"] {
    background: var(--ink);
    color: var(--paper);
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;
const stars = (rating) => (rating ? "★".repeat(rating) + "☆".repeat(5 - rating) : "");
const dateOf = (value) => new Date(value).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

export default function BookPage() {
  const { id } = useParams();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const toLogin = () => navigate("/login", { state: { from: location } });

  const book = useQuery({ queryKey: ["book", id], queryFn: () => bookAPI.get(id), retry: false });
  const reviews = useQuery({ queryKey: ["reviews", id], queryFn: () => reviewAPI.byBook(id) });
  const shelf = useQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine, enabled: isAuthenticated });
  const liked = useQuery({ queryKey: ["liked"], queryFn: reviewAPI.liked, enabled: isAuthenticated });
  const mySpines = useQuery({ queryKey: ["spines-mine"], queryFn: spineAPI.mine, enabled: isAuthenticated });

  const mine = shelf.data?.find((item) => String(item.book.id) === String(id)) ?? null;
  const myReview = mine?.review ?? null;
  const [body, setBody] = useState("");
  const [rating, setRating] = useState(null);
  useEffect(() => {
    setBody(myReview?.body ?? "");
    setRating(myReview?.rating ?? null);
  }, [myReview?.id, myReview?.body, myReview?.rating]);

  const refreshBook = () => {
    queryClient.invalidateQueries({ queryKey: ["book", id] });
    queryClient.invalidateQueries({ queryKey: ["popular-books"] });
  };
  const refreshReviews = () => {
    queryClient.invalidateQueries({ queryKey: ["reviews", id] });
    queryClient.invalidateQueries({ queryKey: ["shelf"] });
    queryClient.invalidateQueries({ queryKey: ["popular-reviews"] });
    refreshBook();
  };
  const fail = (error) => toast.error(messageOf(error));

  const add = useMutation({
    mutationFn: () => shelfAPI.add({ bookId: Number(id) }),
    onSuccess: () => {
      toast.success("내 책장에 꽂았습니다.");
      queryClient.invalidateQueries({ queryKey: ["shelf"] });
      refreshBook();
    },
    onError: fail,
  });
  const setStatus = useMutation({
    mutationFn: (status) => shelfAPI.setStatus(mine.id, status),
    onSuccess: (saved) =>
      queryClient.setQueryData(["shelf"], (list = []) => list.map((item) => (item.id === saved.id ? saved : item))),
    onError: fail,
  });
  const removeFromShelf = useMutation({
    mutationFn: () => shelfAPI.remove(mine.id),
    onSuccess: () => {
      toast.success("책장에서 뺐습니다.");
      refreshReviews();
    },
    onError: fail,
  });
  const saveReview = useMutation({
    mutationFn: () =>
      myReview
        ? reviewAPI.update(myReview.id, { body: body.trim(), rating })
        : reviewAPI.create({ bookId: Number(id), body: body.trim(), rating }),
    onSuccess: () => {
      toast.success(myReview ? "감상평을 고쳤습니다." : "감상평을 남겼습니다.");
      refreshReviews();
    },
    onError: fail,
  });
  const deleteReview = useMutation({
    mutationFn: (reviewId) => reviewAPI.remove(reviewId),
    onSuccess: () => {
      toast.success("감상평을 지웠습니다.");
      refreshReviews();
    },
    onError: fail,
  });
  const like = useMutation({
    mutationFn: ({ reviewId, on }) => (on ? reviewAPI.like(reviewId) : reviewAPI.unlike(reviewId)),
    onSuccess: (result, { reviewId, on }) => {
      queryClient.setQueryData(["liked"], (list = []) => (on ? [...new Set([...list, reviewId])] : list.filter((value) => value !== reviewId)));
      queryClient.setQueryData(["reviews", id], (list = []) =>
        list.map((review) => (review.id === reviewId ? { ...review, likeCount: result.likeCount } : review)),
      );
      queryClient.invalidateQueries({ queryKey: ["popular-reviews"] });
    },
    onError: fail,
  });

  if (book.isPending) return <Notice role="status">책 정보를 가져오는 중...</Notice>;
  if (book.isError)
    return (
      <Page>
        <ErrorText role="alert">{messageOf(book.error)}</ErrorText>
        <p style={{ marginTop: 12 }}>
          <Link to="/books">책 둘러보기로 가기</Link>
        </p>
      </Page>
    );

  const data = book.data;
  // 표지는 내가 다 읽은 책이면 색으로, 꽂아만 둔 책이면 무채색으로. 내 책장에 없는 책은 그대로 보여 줍니다.
  const gray = Boolean(mine) && mine.status !== "done";
  const likedSet = new Set(liked.data ?? []);
  const pendingSpine = mySpines.data?.find((entry) => entry.book.id === data.id && entry.status === "pending");

  return (
    <Page>
      <Top>
        <Cover src={data.coverUrl} alt={`${data.title} 표지`} data-gray={gray} />
        <div>
          <Eyebrow>책</Eyebrow>
          <Title>{data.title}</Title>
          <Facts>
            {data.author && (
              <>
                <dt>저자</dt>
                <dd>{data.author}</dd>
              </>
            )}
            {data.publisher && (
              <>
                <dt>출판사</dt>
                <dd>{data.publisher}</dd>
              </>
            )}
            {data.publishedOn && (
              <>
                <dt>출간</dt>
                <dd>{data.publishedOn}</dd>
              </>
            )}
            {data.pageCount && (
              <>
                <dt>쪽수</dt>
                <dd>{data.pageCount}쪽</dd>
              </>
            )}
            {data.widthMm && data.heightMm && (
              <>
                <dt>크기</dt>
                <dd>
                  {data.widthMm}×{data.heightMm}
                  {data.thicknessMm ? `×${data.thicknessMm}` : ""}mm
                </dd>
              </>
            )}
            <dt>책장</dt>
            <dd>
              {data.shelfCount}명의 책장에 꽂힘 · {data.doneCount}명이 다 읽음
            </dd>
            <dt>책등 사진</dt>
            <dd>
              {data.hasSpine
                ? data.spineCreditName
                  ? `${data.spineCreditName} 님이 올린 사진`
                  : "예스24"
                : "아직 없음 (제목으로 만든 책등으로 보입니다)"}
            </dd>
          </Facts>
          <p style={{ marginTop: 16, fontSize: 13.5 }}>
            <a href={`https://www.yes24.com/product/goods/${data.goodsNo}`} target="_blank" rel="noopener noreferrer">
              예스24에서 보기
            </a>
          </p>

          <Block aria-label="내 책장">
            {!isAuthenticated ? (
              <p>
                <TextButton type="button" onClick={toLogin}>
                  로그인
                </TextButton>
                하면 이 책을 내 책장에 꽂고 감상평을 남길 수 있습니다.
              </p>
            ) : shelf.isPending ? (
              <p style={{ color: "var(--muted)" }}>내 책장을 확인하는 중...</p>
            ) : !mine ? (
              <Button type="button" $solid disabled={add.isPending} onClick={() => add.mutate()}>
                {add.isPending ? "꽂는 중..." : "내 책장에 꽂기"}
              </Button>
            ) : (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "baseline" }}>
                  <strong>내 책장에 꽂힌 책</strong>
                  <Tabs role="group" aria-label="읽기 상태">
                    {Object.entries(STATUS_LABEL).map(([value, text]) => (
                      <Tab
                        key={value}
                        type="button"
                        aria-pressed={mine.status === value}
                        disabled={setStatus.isPending}
                        onClick={() => mine.status !== value && setStatus.mutate(value)}
                      >
                        {text}
                      </Tab>
                    ))}
                  </Tabs>
                  <TextButton
                    type="button"
                    $muted
                    style={{ fontSize: 13 }}
                    disabled={removeFromShelf.isPending}
                    onClick={() =>
                      window.confirm(
                        `'${data.title}'을(를) 책장에서 뺄까요?${myReview ? "\n이 책에 쓴 감상평도 함께 지워집니다." : ""}`,
                      ) && removeFromShelf.mutate()
                    }
                  >
                    책장에서 빼기
                  </TextButton>
                </div>
                {mine.finishedAt && (
                  <p style={{ marginTop: 8, fontSize: 13, color: "var(--muted)" }}>다 읽은 날 {dateOf(mine.finishedAt)}</p>
                )}
                {mine.foundFrom && (
                  <p style={{ marginTop: 8, fontSize: 13, color: "var(--muted)" }}>{mine.foundFrom.name}의 책장에서 발견</p>
                )}
                {mine.recommendedBy && (
                  <NoteLine>
                    <strong>{mine.recommendedBy.name} 님이 추천한 책</strong>
                    {mine.recommendedBy.memo ? `\n${mine.recommendedBy.memo}` : ""}
                  </NoteLine>
                )}
              </>
            )}
          </Block>

          {mine && (
            <Block aria-labelledby="my-review">
              <SectionTitle id="my-review" style={{ fontSize: 22, marginBottom: 12 }}>
                {myReview ? "내 감상평" : "감상평 쓰기"}
              </SectionTitle>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (body.trim()) saveReview.mutate();
                }}
                style={{ display: "grid", gap: 10 }}
              >
                <Stars role="group" aria-label="별점 (선택)">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={`별 ${value}개`}
                      aria-pressed={rating !== null && value <= rating}
                      onClick={() => setRating(rating === value ? null : value)}
                    >
                      ★
                    </button>
                  ))}
                  <span style={{ marginLeft: 8, fontSize: 13, color: "var(--muted)" }}>
                    {rating ? `${rating}점` : "별점은 선택입니다"}
                  </span>
                </Stars>
                <label className="sr-only" htmlFor="review-body">
                  감상평
                </label>
                <Textarea
                  id="review-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={3000}
                  placeholder="이 책을 읽고 남기고 싶은 말을 적어 주세요. 감상평은 이 화면에서 누구나 읽을 수 있습니다."
                />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
                  <Button type="submit" $solid disabled={!body.trim() || saveReview.isPending}>
                    {saveReview.isPending ? "저장하는 중..." : myReview ? "고치기" : "남기기"}
                  </Button>
                  {myReview && (
                    <TextButton
                      type="button"
                      $muted
                      disabled={deleteReview.isPending}
                      onClick={() => window.confirm("감상평을 지울까요?") && deleteReview.mutate(myReview.id)}
                    >
                      지우기
                    </TextButton>
                  )}
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>{body.trim().length}/3000자</span>
                </div>
              </form>
            </Block>
          )}

          {mine && !data.hasSpine && (
            <SpineUpload
              book={data}
              pending={pendingSpine}
              onDone={() => queryClient.invalidateQueries({ queryKey: ["spines-mine"] })}
            />
          )}
        </div>
      </Top>

      <section style={{ marginTop: 72 }} aria-labelledby="reviews-title">
        <SectionTitle id="reviews-title">이 책의 감상평 {reviews.data ? reviews.data.length : ""}</SectionTitle>
        {reviews.isPending && <Notice style={{ paddingLeft: 0 }}>감상평을 가져오는 중...</Notice>}
        {reviews.isError && <ErrorText role="alert">{messageOf(reviews.error)}</ErrorText>}
        {reviews.data?.length === 0 && (
          <p style={{ marginTop: 14, color: "var(--muted)" }}>아직 감상평이 없습니다. 첫 감상평을 남겨 보세요.</p>
        )}
        {reviews.data?.length > 0 && (
          <ReviewList>
            {reviews.data.map((review) => {
              const own = review.userId === user?.id;
              const on = likedSet.has(review.id);
              return (
                <ReviewItem key={review.id}>
                  <ReviewBody>{review.body}</ReviewBody>
                  <ReviewMeta>
                    <strong style={{ color: "var(--ink)" }}>{review.authorName}</strong>
                    {review.rating && <span aria-label={`별점 ${review.rating}점`}>{stars(review.rating)}</span>}
                    <span>{dateOf(review.createdAt)}</span>
                    <LikeButton
                      type="button"
                      aria-pressed={on}
                      disabled={own || like.isPending}
                      title={own ? "자기 감상평에는 좋아요를 누를 수 없습니다" : undefined}
                      onClick={() => (isAuthenticated ? like.mutate({ reviewId: review.id, on: !on }) : toLogin())}
                    >
                      좋아요 {review.likeCount}
                    </LikeButton>
                    {!own && isAuthenticated && isAdmin() && (
                      <TextButton
                        type="button"
                        $muted
                        onClick={() => window.confirm("관리자 권한으로 이 감상평을 지울까요?") && deleteReview.mutate(review.id)}
                      >
                        관리자: 지우기
                      </TextButton>
                    )}
                  </ReviewMeta>
                </ReviewItem>
              );
            })}
          </ReviewList>
        )}
      </section>
    </Page>
  );
}

// 책등 사진 올리기: 예스24에 책등 사진이 없는 책을 꽂아 둔 회원이 직접 찍은 사진을 제보합니다.
function SpineUpload({ book, pending, onDone }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const upload = useMutation({
    mutationFn: () => spineAPI.upload(book.id, file),
    onSuccess: () => {
      toast.success("사진을 올렸습니다. 관리자가 확인하면 모든 책장에 이 책등으로 보입니다.");
      setFile(null);
      setPreview(null);
      onDone();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const choose = (event) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) {
      toast.error("jpeg, png, webp 사진만 올릴 수 있습니다.");
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      toast.error("사진은 5MB 이하만 올릴 수 있습니다.");
      return;
    }
    setFile(picked);
  };

  return (
    <Block aria-labelledby="spine-upload">
      <SectionTitle id="spine-upload" style={{ fontSize: 22, marginBottom: 8 }}>
        책등 사진 올리기
      </SectionTitle>
      {pending ? (
        <p style={{ color: "var(--muted)" }}>
          올린 사진을 관리자가 확인하고 있습니다. <Link to="/activity">내 제보 보기</Link>
        </p>
      ) : (
        <>
          <p style={{ color: "var(--muted)", fontSize: 14 }}>
            이 책은 예스24에 책등 사진이 없습니다. 가지고 있는 책의 책등을 세로로 길게 찍어 올려 주세요. 관리자가
            승인하면 모든 사람의 책장에서 이 사진으로 보입니다. (jpeg·png·webp, 5MB 이하)
          </p>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} hidden />
          <div style={{ display: "flex", gap: 16, alignItems: "flex-end", marginTop: 14, flexWrap: "wrap" }}>
            {preview && (
              <img src={preview} alt="올릴 책등 사진 미리 보기" style={{ height: 220, maxWidth: 90, objectFit: "cover" }} />
            )}
            <Button type="button" onClick={() => input.current?.click()}>
              {file ? "다른 사진 고르기" : "사진 고르기"}
            </Button>
            {file && (
              <Button type="button" $solid disabled={upload.isPending} onClick={() => upload.mutate()}>
                {upload.isPending ? "올리는 중..." : "올리기"}
              </Button>
            )}
          </div>
        </>
      )}
    </Block>
  );
}
