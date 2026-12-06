import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, userAPI } from "../services/api";
import {
  Actions,
  Baseline,
  Button,
  ErrorText,
  Field,
  Fill,
  Head,
  Input,
  Muted,
  Pad,
  Row,
  Rows,
  Screen,
  Stack,
  TextButton,
} from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

const PROVIDER = { email: "이메일", google: "Google", "custom:naver": "네이버" };

// 내 계정: 책장에 붙는 이름을 바꾸고, 로그아웃하거나 계정을 그만 쓸 수 있습니다.
export default function AccountPage() {
  usePageTitle("계정");
  const { user, checkAuthStatus, logout } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ defaultValues: { name: user.name } });

  const save = async ({ name }) => {
    try {
      await userAPI.updateProfile({ name: name.trim() });
      await checkAuthStatus();
      toast.success("이름을 바꿨습니다.");
    } catch (error) {
      toast.error(messageOf(error));
    }
  };
  const leave = async () => {
    if (!window.confirm("계정을 비활성화하면 다시 로그인할 수 없고, 책장도 더 이상 보이지 않습니다. 계속할까요?")) return;
    try {
      await userAPI.deactivate();
      await logout();
      navigate("/");
      toast.success("계정을 비활성화했습니다.");
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  const signOut = async () => {
    try {
      await logout();
      navigate("/");
    } catch {
      toast.error("로그아웃하지 못했습니다. 다시 시도해 주세요.");
    }
  };

  return (
    <Screen>
      <Head label="내 계정" title={user.name} />
      <Pad style={{ paddingTop: 44, paddingBottom: 48 }}>
        <Stack $gap={36} style={{ width: "min(100%, 440px)" }}>
          <Stack as="form" $gap={16} onSubmit={handleSubmit(save)} noValidate>
            <Field>
              책장에 붙는 이름 (책장과 감상평에 보입니다)
              <Input
                aria-invalid={Boolean(errors.name)}
                {...register("name", {
                  required: "이름을 입력하세요.",
                  maxLength: { value: 80, message: "이름은 80자까지 쓸 수 있습니다." },
                  validate: (value) => value.trim().length > 0 || "이름을 입력하세요.",
                })}
              />
              {errors.name && <ErrorText>{errors.name.message}</ErrorText>}
            </Field>
            <div>
              <Button type="submit" $primary disabled={isSubmitting || !isDirty}>
                {isSubmitting ? "저장하는 중..." : "저장"}
              </Button>
            </div>
          </Stack>
          <Rows as="dl">
            {[
              ["이메일", user.email || "(없음)"],
              ["로그인 방식", PROVIDER[user.provider] ?? user.provider],
              ["권한", user.userType === "admin" ? "관리자" : "회원"],
            ].map(([term, value]) => (
              <Row as="div" key={term} style={{ padding: "8px 0" }}>
                <Muted as="dt" style={{ width: 96 }}>
                  {term}
                </Muted>
                <dd>{value}</dd>
              </Row>
            ))}
          </Rows>
          <Actions style={{ gap: 18 }}>
            <Button type="button" onClick={signOut}>
              로그아웃
            </Button>
            <TextButton type="button" onClick={leave}>
              계정 비활성화(탈퇴)
            </TextButton>
          </Actions>
        </Stack>
      </Pad>
      <Fill />
      <Baseline left="다른 사람에게는 이름과 책장만 보입니다" right={<Link to="/activity">내가 보낸 추천과 제보 →</Link>} />
    </Screen>
  );
}
