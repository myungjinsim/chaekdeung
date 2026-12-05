import React from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { recommendationAPI } from "../../services/api";
import { Muted, Row, Rows } from "../../components/ui";
import { EditableText, Status, TabBody, day, useFail } from "./parts";

// 추천 메모 탭: 회원끼리 주고받은 추천 메모를 고치거나 추천을 지웁니다.
export default function MemoTab() {
  const queryClient = useQueryClient();
  const fail = useFail();
  const { data, isPending, isError, error } = useQuery({ queryKey: ["admin-memos"], queryFn: recommendationAPI.all });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-memos"] });
  const update = useMutation({ mutationFn: ({ id, memo }) => recommendationAPI.updateMemo(id, memo), onSuccess: refresh, onError: fail });
  const remove = useMutation({ mutationFn: (id) => recommendationAPI.remove(id), onSuccess: refresh, onError: fail });
  const STATE = { pending: "기다리는 중", shelved: "꽂힘", returned: "돌려보냄" };
  const query = { isPending, isError, error };
  return (
    <TabBody label="추천 메모" left="회원끼리 주고받은 추천 메모입니다. 부적절한 메모를 고치거나 추천을 지울 수 있습니다">
      <Status query={query} empty={data?.length === 0} emptyText="추천이 없습니다." />
      <Rows style={{ maxWidth: 860 }}>
        {data?.map((item) => (
          <Row key={item.id} style={{ display: "block", padding: "18px 0" }}>
            <Muted $small style={{ display: "block", marginBottom: 6 }}>
              <Link to={`/book/${item.book.id}`} style={{ color: "var(--ink)", fontWeight: 700 }}>
                {item.book.title}
              </Link>{" "}
              · {item.recommenderName} → {item.ownerName} · {STATE[item.status]} · {day(item.createdAt)}
            </Muted>
            <EditableText
              value={item.memo}
              maxLength={200}
              saving={update.isPending}
              onSave={(memo) => update.mutateAsync({ id: item.id, memo })}
              onDelete={() => window.confirm("이 추천을 지울까요?") && remove.mutate(item.id)}
            />
          </Row>
        ))}
      </Rows>
    </TabBody>
  );
}
