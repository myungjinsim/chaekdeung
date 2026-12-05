import React from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { authAPIService } from "../services/authApi";
import { messageOf } from "../services/api";
import { Button, ErrorText, Field, Input, Narrow, SectionTitle, TextButton } from "../components/ui";

const PROVIDER = { email: "이메일", google: "Google", "custom:naver": "네이버" };

// 내 계정: 닉네임을 바꾸고, 계정을 그만 쓸 수 있습니다.
export default function AccountPage() {
  const { user, checkAuthStatus, logout } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ defaultValues: { name: user.name } });

  const save = async ({ name }) => {
    try {
      await authAPIService.updateProfile({ name: name.trim() });
      await checkAuthStatus();
      toast.success("닉네임을 바꿨습니다.");
    } catch (error) {
      toast.error(messageOf(error));
    }
  };
  const leave = async () => {
    if (!window.confirm("계정을 비활성화하면 다시 로그인할 수 없고, 책장도 더 이상 보이지 않습니다. 계속할까요?")) return;
    try {
      await authAPIService.deactivateAccount();
      await logout();
      navigate("/");
      toast.success("계정을 비활성화했습니다.");
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  return (
    <Narrow>
      <SectionTitle as="h1" style={{ margin: "24px 0 28px" }}>
        내 계정
      </SectionTitle>
      <form onSubmit={handleSubmit(save)} style={{ display: "grid", gap: 20 }} noValidate>
        <Field>
          닉네임 (책장과 감상평에 보이는 이름)
          <Input
            aria-invalid={Boolean(errors.name)}
            {...register("name", {
              required: "닉네임을 입력하세요.",
              maxLength: { value: 80, message: "닉네임은 80자까지 쓸 수 있습니다." },
              validate: (value) => value.trim().length > 0 || "닉네임을 입력하세요.",
            })}
          />
          {errors.name && <ErrorText>{errors.name.message}</ErrorText>}
        </Field>
        <Button type="submit" $solid disabled={isSubmitting || !isDirty}>
          {isSubmitting ? "저장하는 중..." : "저장"}
        </Button>
      </form>
      <dl style={{ marginTop: 36, display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 20px", fontSize: 14 }}>
        <dt style={{ color: "var(--muted)" }}>이메일</dt>
        <dd style={{ margin: 0 }}>{user.email || "(없음)"}</dd>
        <dt style={{ color: "var(--muted)" }}>로그인 방식</dt>
        <dd style={{ margin: 0 }}>{PROVIDER[user.provider] ?? user.provider}</dd>
        <dt style={{ color: "var(--muted)" }}>권한</dt>
        <dd style={{ margin: 0 }}>{user.userType === "admin" ? "관리자" : "회원"}</dd>
      </dl>
      <p style={{ marginTop: 40, fontSize: 13.5 }}>
        <TextButton type="button" $muted onClick={leave}>
          계정 비활성화(탈퇴)
        </TextButton>
      </p>
    </Narrow>
  );
}
