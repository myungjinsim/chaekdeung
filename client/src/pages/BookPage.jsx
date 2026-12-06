import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import styled from "@emotion/styled";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { bookAPI, messageOf, reviewAPI, shelfAPI } from "../services/api";
import theme from "../styles/theme";
import BookVisual, { Beside, BookGhost, Standing } from "../components/BookVisual";
import { BookQuotes, MyQuotes } from "../components/BookQuotes";
import useBookQuotes from "../utils/useBookQuotes";
import {
  Actions,
  Baseline,
  Button,
  ErrorText,
  Fill,
  Label,
  Muted,
  Notice,
  Quote,
  Screen,
  Stack,
  Strip,
  Tab,
  Tabs,
  TextButton,
  Textarea,
  Title,
  mobile,
} from "../components/ui";
import { STATUS_LABEL, authorName } from "../utils/spine";
import usePageTitle from "../utils/usePageTitle";

// 책 상세: 왼쪽 열 맨 위에 책(책등 + 표지)이 선반 선 위에 서 있고, 그 윗선에 맞춰 가운데에 책 정보와 내 기록,
// 오른쪽에 이 책에 모인 감상평(누구나 읽음)이 나란히 놓입니다. 선반 선은 책 바로 아래에 긋습니다
// (화면 아래에 고정하지 않으므로 세로로 긴 화면에서도 책과 글이 떨어지지 않습니다).
// 회원은 여기서 책을 꽂고, 읽기 상태를 바꾸고, 감상평을 쓰고, 책에서 옮겨 적은 문장을 남기고,
// 다른 사람의 감상평과 문장에 좋아요를 누릅니다. 가운데 열과 오른쪽 열은 글자 탭(감상평 / 문장)으로 나눠 봅니다.
const { size } = theme;

const BackRow = styled.p`
  padding: 30px var(--side) 0;
`;
const BookColumns = styled.div`
  display: grid;
  grid-template-columns: 422px minmax(0, 440px) minmax(260px, 1fr);
  column-gap: 50px;
  padding: 26px var(--side) 0;
  overflow-x: clip;
  @media (max-width: 1180px) {
    grid-template-columns: 422px minmax(0, 1fr);
    & > :last-child {
      grid-column: 2;
    }
  }
  ${mobile} {
    display: block;
    & > * + * {
      margin-top: 30px;
    }
  }
`;
const Stars = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  button {
    padding: 2px;
    border: 0;
    background: none;
    font-size: ${size.body}px;
    line-height: 1;
    color: var(--hairline);
  }
  button[aria-pressed="true"] {
    color: var(--ink);
  }
`;
const Review = styled.li`
  padding: 20px 0;
  border-bottom: 1px solid var(--hairline);
  &:first-of-type {
    padding-top: 0;
  }
  p {
    margin-bottom: 10px;
    font-size: ${size.body}px;
    line-height: 1.65;
    white-space: pre-wrap;
  }
`;
const stars = (rating) => (rating ? "★".repeat(rating) + "☆".repeat(5 - rating) : "");
const dateOf = (value) => new Date(value).toLocaleDateString("ko-KR");

export default function BookPage() {
  const { id } = useParams();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const toLogin = () => navigate("/login", { state: { from: location } });

  const book = useQuery({ queryKey: ["book", id], queryFn: () => bookAPI.get(id), retry: false });
  usePageTitle(book.data?.title);
  const reviews = useQuery({ queryKey: ["reviews", id], queryFn: () => reviewAPI.byBook(id) });
  const shelf = useQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine, enabled: isAuthenticated });
  const liked = useQuery({ queryKey: ["liked"], queryFn: reviewAPI.liked, enabled: isAuthenticated });

  const mine = shelf.data?.find((item) => String(item.book.id) === String(id)) ?? null;
  const myReview = mine?.review ?? null;
  // 문장(책에서 옮겨 적은 문장). 가운데 열과 오른쪽 열에서 감상평과 탭으로 나눠 봅니다.
  const bookQuotes = useBookQuotes(id);
  const [panel, setPanel] = useState("review"); // 가운데 열: review | quotes
  const [side, setSide] = useState("reviews"); // 오른쪽 열: reviews | quotes
  // 다른 책으로 넘어가면 탭을 처음(감상평)으로 돌립니다.
  useEffect(() => {
    setPanel("review");
    setSide("reviews");
  }, [id]);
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

  if (book.isPending)
    return (
      <Screen>
        <BackRow aria-hidden="true">&nbsp;</BackRow>
        <BookColumns>
          <Standing>
            <BookGhost />
          </Standing>
          <Beside>
            <Muted role="status">책 정보를 가져오는 중...</Muted>
          </Beside>
        </BookColumns>
      </Screen>
    );
  if (book.isError)
    return (
      <Screen>
        <Notice as="div">
          <ErrorText role="alert">{messageOf(book.error)}</ErrorText>
        </Notice>
        <Fill />
        <Baseline right={<Link to="/">둘러보기 →</Link>} />
      </Screen>
    );

  const data = book.data;
  // 내가 다 읽은 책이면 실제 모습으로, 꽂아만 둔 책이면 무채색으로. 내 책장에 없는 책은 그대로 보여 줍니다.
  const gray = Boolean(mine) && mine.status !== "done";
  const likedSet = new Set(liked.data ?? []);
  const meta = [authorName(data.author), data.publisher, data.publishedOn?.slice(0, 4), data.pageCount ? `${data.pageCount}쪽` : null]
    .filter(Boolean)
    .join(" · ");
  const spineSource = data.hasSpine
    ? `책등 사진 ${data.spineCreditName ? `${data.spineCreditName} 님` : "예스24"}`
    : "책등 사진 없음";

  return (
    <Screen>
      <BackRow>
        <TextButton as={Link} to={mine ? "/my" : "/"} style={{ fontSize: size.label }}>
          ← {mine ? "내 책장" : "둘러보기"}
        </TextButton>
      </BackRow>
      <BookColumns>
        <Standing>
          <BookVisual book={data} gray={gray} reading={mine?.status === "reading"} />
        </Standing>

        <Beside>
          <Muted $small>{meta}</Muted>
          <Title style={{ margin: "14px 0 22px", lineHeight: 1.12 }}>{data.title}</Title>
          {!isAuthenticated ? (
            <Stack $gap={14} style={{ justifyItems: "start" }}>
              <Muted>로그인하면 이 책을 내 책장에 꽂고 감상평을 남길 수 있습니다.</Muted>
              <Button type="button" $primary onClick={toLogin}>
                로그인
              </Button>
            </Stack>
          ) : shelf.isPending ? (
            <Muted>내 책장을 확인하는 중...</Muted>
          ) : !mine ? (
            <Button type="button" $primary disabled={add.isPending} onClick={() => add.mutate()}>
              {add.isPending ? "꽂는 중..." : "내 책장에 꽂기"}
            </Button>
          ) : (
            <>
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
              <Muted $small style={{ display: "block", marginTop: 16 }}>
                {[
                  mine.finishedAt && `다 읽은 날 ${dateOf(mine.finishedAt)}`,
                  mine.foundFrom && `${mine.foundFrom.name}의 책장에서 발견`,
                  mine.recommendedBy && `${mine.recommendedBy.name} 님이 추천한 책`,
                ]
                  .filter(Boolean)
                  .join(" · ") || "내 책장에 꽂힌 책"}
              </Muted>
              {mine.recommendedBy?.memo && <Quote style={{ marginTop: 16 }}>{mine.recommendedBy.memo}</Quote>}

              <Tabs role="group" aria-label="내 기록" style={{ margin: "38px 0 16px" }}>
                <Tab type="button" aria-pressed={panel === "review"} onClick={() => setPanel("review")}>
                  감상평
                </Tab>
                <Tab type="button" aria-pressed={panel === "quotes"} onClick={() => setPanel("quotes")}>
                  문장 {bookQuotes.mine.length}
                </Tab>
              </Tabs>
              {panel === "quotes" ? (
                <MyQuotes mine={bookQuotes.mine} create={bookQuotes.create} remove={bookQuotes.remove} />
              ) : (
              <Stack
                as="form"
                $gap={12}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (body.trim()) saveReview.mutate();
                }}
              >
                <Textarea
                  id="review-body"
                  aria-label="내 감상평"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={3000}
                  placeholder="이 책을 읽고 남기고 싶은 말을 적어 주세요. 감상평은 이 화면에서 누구나 읽을 수 있습니다."
                />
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
                  <Muted $small style={{ marginLeft: 8 }}>
                    {rating ? `${rating}점` : "별점은 선택입니다"} · {body.trim().length} / 3000
                  </Muted>
                </Stars>
                <Actions style={{ gap: 16, marginTop: 8 }}>
                  <Button type="submit" $primary disabled={!body.trim() || saveReview.isPending}>
                    {saveReview.isPending ? "저장하는 중..." : "감상평 저장"}
                  </Button>
                  {myReview && (
                    <TextButton
                      type="button"
                      disabled={deleteReview.isPending}
                      onClick={() => window.confirm("감상평을 지울까요?") && deleteReview.mutate(myReview.id)}
                    >
                      감상평 지우기
                    </TextButton>
                  )}
                  <TextButton
                    type="button"
                    disabled={removeFromShelf.isPending}
                    onClick={() =>
                      window.confirm(
                        `'${data.title}'을(를) 책장에서 뺄까요?${myReview ? "\n이 책에 쓴 감상평도 함께 지워집니다." : ""}`,
                      ) && removeFromShelf.mutate()
                    }
                  >
                    책장에서 빼기
                  </TextButton>
                </Actions>
              </Stack>
              )}
            </>
          )}
          <Muted $small style={{ display: "block", marginTop: 34 }}>
            {data.shelfCount}명의 책장에 꽂힘 · {data.doneCount}명이 다 읽음 · {spineSource} ·{" "}
            <a href={`https://www.yes24.com/product/goods/${data.goodsNo}`} target="_blank" rel="noopener noreferrer">
              예스24에서 보기 ↗
            </a>
          </Muted>
          {mine && !data.hasSpine && (
            <p style={{ marginTop: 10 }}>
              <TextButton as={Link} to={`/book/${data.id}/spine`} $ink>
                이 책의 책등 사진 올리기 →
              </TextButton>
            </p>
          )}
        </Beside>

        <Beside as="section" aria-label="이 책의 감상평과 문장">
          <Tabs id="reviews-title" role="group" aria-label="감상평과 문장" style={{ marginBottom: 26 }}>
            <Tab type="button" aria-pressed={side === "reviews"} onClick={() => setSide("reviews")}>
              감상평 {reviews.data ? reviews.data.length : ""}
            </Tab>
            <Tab type="button" aria-pressed={side === "quotes"} onClick={() => setSide("quotes")}>
              문장 {bookQuotes.quotes.data ? bookQuotes.quotes.data.length : ""}
            </Tab>
          </Tabs>
          {side === "quotes" ? (
            <BookQuotes
              quotes={bookQuotes.quotes}
              likedSet={bookQuotes.likedSet}
              like={bookQuotes.like}
              remove={bookQuotes.remove}
              userId={user?.id}
              canLike={isAuthenticated}
              isAdmin={isAuthenticated && isAdmin()}
              onNeedLogin={toLogin}
            />
          ) : (
          <>
          {reviews.isPending && <Muted role="status">감상평을 가져오는 중...</Muted>}
          {reviews.isError && <ErrorText role="alert">{messageOf(reviews.error)}</ErrorText>}
          {reviews.data?.length === 0 && <Muted>아직 감상평이 없습니다. 첫 감상평을 남겨 보세요.</Muted>}
          <ul>
            {reviews.data?.map((review) => {
              const own = review.userId === user?.id;
              const on = likedSet.has(review.id);
              return (
                <Review key={review.id}>
                  <p>{review.body}</p>
                  <Muted $small>
                    {review.authorName} · {dateOf(review.createdAt)}
                    {review.rating && <span aria-label={`별점 ${review.rating}점`}> · {stars(review.rating)}</span>}
                    {" · "}
                    <TextButton
                      type="button"
                      $ink={on}
                      aria-pressed={on}
                      disabled={own || like.isPending}
                      title={own ? "자기 감상평에는 좋아요를 누를 수 없습니다" : on ? "좋아요 취소" : "좋아요"}
                      style={{ fontSize: size.label, fontWeight: on ? 700 : 400 }}
                      onClick={() => (isAuthenticated ? like.mutate({ reviewId: review.id, on: !on }) : toLogin())}
                    >
                      좋아요 {review.likeCount}
                    </TextButton>
                    {!own && isAuthenticated && isAdmin() && (
                      <>
                        {" · "}
                        <TextButton
                          type="button"
                          style={{ fontSize: size.label }}
                          onClick={() => window.confirm("관리자 권한으로 이 감상평을 지울까요?") && deleteReview.mutate(review.id)}
                        >
                          관리자: 지우기
                        </TextButton>
                      </>
                    )}
                  </Muted>
                </Review>
              );
            })}
          </ul>
          </>
          )}
        </Beside>
      </BookColumns>
      {/* 안내 줄은 내용이 끝나는 곳에 둡니다(책과 글이 책보다 짧으면 선반 선 바로 아래). */}
      <Strip left="감상평과 문장은 이 책을 책장에 꽂은 회원만 남길 수 있습니다" />
    </Screen>
  );
}
