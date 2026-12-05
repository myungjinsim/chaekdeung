import React from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reviewAPI } from "../../services/api";
import { Muted, Row, Rows } from "../../components/ui";
import { EditableText, Status, TabBody, day, useFail } from "./parts";

// 감상평 탭: 최근 감상평을 고치거나 지웁니다.
export default function ReviewTab() {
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
  const query = { isPending, isError, error };
  return (
    <TabBody label="감상평" left="최근 감상평 100편까지 보입니다">
      <Status query={query} empty={data?.length === 0} emptyText="감상평이 없습니다." />
      <Rows style={{ maxWidth: 860 }}>
        {data?.map((review) => (
          <Row key={review.id} style={{ display: "block", padding: "18px 0" }}>
            <Muted $small style={{ display: "block", marginBottom: 6 }}>
              <Link to={`/book/${review.bookId}`} style={{ color: "var(--ink)", fontWeight: 700 }}>
                {review.book?.title ?? "책 보기"}
              </Link>{" "}
              · {review.authorName} · {day(review.createdAt)} · 좋아요 {review.likeCount}
            </Muted>
            <EditableText
              value={review.body}
              maxLength={3000}
              saving={update.isPending}
              onSave={(body) => update.mutateAsync({ id: review.id, body })}
              onDelete={() => window.confirm("이 감상평을 지울까요?") && remove.mutate(review.id)}
            />
          </Row>
        ))}
      </Rows>
    </TabBody>
  );
}
