import { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, shelfAPI } from "../services/api";

// 남의 책장이나 인기 TOP을 구경하다가 "내 책장에 꽂기"를 누를 때 쓰는 공통 동작입니다.
//   ownedBookIds : 내 책장에 이미 있는 책 번호들(로그인했을 때만, 아니면 null)
//   add(book, fromOwnerId) : '읽을 책'으로 내 책장에 꽂습니다. 책장 주인의 ID를 주면 어디서 발견했는지 남습니다.
//   비회원이 누르면 로그인 화면으로 보내고, 로그인 뒤 보던 화면으로 돌아옵니다.
export default function useMyShelf() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: shelf } = useQuery({ queryKey: ["shelf"], queryFn: shelfAPI.mine, enabled: isAuthenticated });
  const ownedBookIds = useMemo(
    () => (isAuthenticated && shelf ? new Set(shelf.map((item) => item.book.id)) : null),
    [isAuthenticated, shelf],
  );
  const mutation = useMutation({
    mutationFn: ({ book, fromOwnerId }) => shelfAPI.add({ bookId: book.id, ...(fromOwnerId ? { fromOwnerId } : {}) }),
    onSuccess: (item) => {
      queryClient.setQueryData(["shelf"], (list = []) => [...list, item]);
      queryClient.invalidateQueries({ queryKey: ["popular-books"] });
      toast.success(`'${item.book.title}'을(를) 내 책장에 '읽을 책'으로 꽂았습니다.`);
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const add = (book, fromOwnerId) => {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location } });
      return;
    }
    mutation.mutate({ book, fromOwnerId });
  };
  return { ownedBookIds, add, addingBookId: mutation.isPending ? mutation.variables.book.id : null };
}
