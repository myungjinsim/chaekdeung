import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useAuth } from "../../contexts/AuthContext";
import { userAPI } from "../../services/api";
import { Row, RowMain, Rows, TextButton } from "../../components/ui";
import { Status, TabBody, day, useFail } from "./parts";

// 회원 탭: 관리자 지정·해제, 계정 정지·해제.
const PROVIDER = { email: "이메일", google: "Google", "custom:naver": "네이버" };

export default function UserTab() {
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const fail = useFail();
  const { data, isPending, isError, error } = useQuery({ queryKey: ["admin-users"], queryFn: userAPI.all });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  const changeType = useMutation({
    mutationFn: ({ id, userType }) => userAPI.setType(id, userType),
    onSuccess: () => {
      toast.success("역할을 바꿨습니다.");
      refresh();
    },
    onError: fail,
  });
  const setActive = useMutation({
    mutationFn: ({ id, isActive }) => userAPI.setActive(id, isActive),
    onSuccess: (_result, { isActive }) => {
      toast.success(isActive ? "정지를 풀었습니다." : "계정을 정지했습니다.");
      refresh();
    },
    onError: fail,
  });
  const users = data ?? [];
  const query = { isPending, isError, error };
  return (
    <TabBody label="회원" left="정지한 회원은 로그인할 수 없고 책장도 보이지 않습니다">
      <Status query={query} empty={!isPending && !isError && !users.length} emptyText="회원이 없습니다." />
      <Rows style={{ maxWidth: 980 }}>
        {users.map((user) => (
          <Row key={user.id} style={{ flexWrap: "wrap" }}>
            <RowMain>
              <strong>
                {user.name}
                {user.userType === "admin" && " · 관리자"}
                {!user.isActive && " · 정지됨"}
              </strong>
              <span>
                {user.email || "(이메일 없음)"} · {PROVIDER[user.provider] ?? user.provider} 로그인 · {day(user.createdAt)} 가입
              </span>
            </RowMain>
            {user.isActive && (
              <TextButton
                type="button"
                $ink
                disabled={changeType.isPending}
                onClick={() =>
                  window.confirm(
                    user.userType === "admin"
                      ? `${user.name} 님의 관리자 권한을 해제할까요?`
                      : `${user.name} 님을 관리자로 지정할까요?`,
                  ) && changeType.mutate({ id: user.id, userType: user.userType === "admin" ? "user" : "admin" })
                }
              >
                {user.userType === "admin" ? "관리자 해제" : "관리자로 지정"}
              </TextButton>
            )}
            {user.id !== me.id && (
              <TextButton
                type="button"
                disabled={setActive.isPending}
                onClick={() =>
                  window.confirm(user.isActive ? `${user.name} 님의 계정을 정지할까요?` : `${user.name} 님의 정지를 풀까요?`) &&
                  setActive.mutate({ id: user.id, isActive: !user.isActive })
                }
              >
                {user.isActive ? "계정 정지" : "정지 풀기"}
              </TextButton>
            )}
          </Row>
        ))}
      </Rows>
    </TabBody>
  );
}
