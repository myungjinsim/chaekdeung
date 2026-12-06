import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, quoteAPI } from "../services/api";

// 책 한 권의 문장(책에서 옮겨 적은 문장)을 다루는 공통 동작입니다. 책 상세의 가운데 열과 오른쪽 열이 함께 씁니다.
//   quotes  : 이 책에서 모인 문장(누구나 읽음). 좋아요 많은 순
//   mine    : 그 가운데 내가 남긴 것(최신 순)
//   likedSet: 내가 좋아요를 누른 문장 번호들
//   create({ body, page }) / remove(id) / like({ id, on })
export default function useBookQuotes(bookId) {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const key = ["quotes", String(bookId)];
  const quotes = useQuery({ queryKey: key, queryFn: () => quoteAPI.byBook(bookId) });
  const liked = useQuery({ queryKey: ["liked-quotes"], queryFn: quoteAPI.liked, enabled: isAuthenticated });
  const likedSet = useMemo(() => new Set(liked.data ?? []), [liked.data]);
  const mine = useMemo(
    () =>
      (quotes.data ?? [])
        .filter((quote) => quote.userId === user?.id)
        .sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt) || second.id - first.id),
    [quotes.data, user?.id],
  );
  const fail = (error) => toast.error(messageOf(error));
  // 문장 수는 책장의 숫자 줄과 모은 문장 화면에도 쓰이므로 함께 새로 받습니다.
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: ["shelf"] });
    queryClient.invalidateQueries({ queryKey: ["user-quotes"] });
  };
  const create = useMutation({
    mutationFn: ({ body, page }) => quoteAPI.create({ bookId: Number(bookId), body, page }),
    onSuccess: () => {
      toast.success("문장을 남겼습니다.");
      refresh();
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id) => quoteAPI.remove(id),
    onSuccess: () => {
      toast.success("문장을 지웠습니다.");
      refresh();
    },
    onError: fail,
  });
  const like = useMutation({
    mutationFn: ({ id, on }) => (on ? quoteAPI.like(id) : quoteAPI.unlike(id)),
    onSuccess: (result, { id, on }) => {
      queryClient.setQueryData(["liked-quotes"], (list = []) => (on ? [...new Set([...list, id])] : list.filter((value) => value !== id)));
      queryClient.setQueryData(key, (list = []) => list.map((quote) => (quote.id === id ? { ...quote, likeCount: result.likeCount } : quote)));
      queryClient.invalidateQueries({ queryKey: ["user-quotes"] });
    },
    onError: fail,
  });
  return { quotes, mine, likedSet, create, remove, like };
}
