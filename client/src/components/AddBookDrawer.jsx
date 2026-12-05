import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { messageOf, shelfAPI } from "../services/api";
import BookSearch from "./BookSearch";
import { Button, Drawer, Muted } from "./ui";

// 책 꽂기 창(오른쪽에서 나옵니다). 결과마다 꽂을 때의 상태를 바로 고르고, 창을 닫지 않고 이어서 꽂습니다.
export default function AddBookDrawer({ shelf, initialQuery = "", onClose }) {
  const queryClient = useQueryClient();
  const [count, setCount] = useState(0);
  const onShelf = new Set(shelf.map((item) => item.book.goodsNo));
  const add = useMutation({
    mutationFn: ({ goodsNo, status }) => shelfAPI.add({ goodsNo, status }),
    onSuccess: (item) => {
      queryClient.setQueryData(["shelf"], (list = []) => [...list, item]);
      setCount((value) => value + 1);
    },
    onError: (failure) => toast.error(messageOf(failure)),
  });
  const adding = (item, status) => add.isPending && add.variables.goodsNo === item.goodsNo && add.variables.status === status;

  return (
    <Drawer
      label="내 책장에"
      title="책 꽂기"
      onClose={onClose}
      footer={
        <>
          <span role="status">지금까지 {count}권 꽂음</span>
          <Button type="button" $primary onClick={onClose}>
            다 꽂았어요
          </Button>
        </>
      }
    >
      <BookSearch
        initialQuery={initialQuery}
        renderAction={(item) =>
          onShelf.has(item.goodsNo) ? (
            <Muted>이미 꽂힌 책</Muted>
          ) : (
            <>
              <Button
                type="button"
                disabled={add.isPending}
                onClick={() => add.mutate({ goodsNo: item.goodsNo, status: "to_read" })}
                aria-label={`${item.title} 읽을 책으로 꽂기`}
              >
                {adding(item, "to_read") ? "꽂는 중..." : "읽을 책으로"}
              </Button>
              <Button
                type="button"
                $primary
                disabled={add.isPending}
                onClick={() => add.mutate({ goodsNo: item.goodsNo, status: "done" })}
                aria-label={`${item.title} 다 읽은 책으로 꽂기`}
              >
                {adding(item, "done") ? "꽂는 중..." : "다 읽은 책으로"}
              </Button>
            </>
          )
        }
      />
    </Drawer>
  );
}
