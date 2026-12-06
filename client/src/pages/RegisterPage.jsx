import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import AuthLayout from "../components/AuthLayout";
import SocialLoginButtons from "../components/SocialLoginButtons";
import { Button, ErrorText, Field, Input, Stack, TextButton } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 회원가입: 이메일과 비밀번호만 받습니다. 책장에 붙일 이름은 가입 직후 "책장 만들기" 첫 화면에서 정합니다.
export default function RegisterPage() {
  usePageTitle("회원가입");
  const { register: signUp, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm();

  useEffect(() => {
    if (isAuthenticated) navigate("/my", { replace: true });
  }, [isAuthenticated, navigate]);

  const submit = async ({ email, password }) => {
    // 이름은 우선 이메일 앞부분으로 두고, 다음 화면에서 바꿉니다.
    const result = await signUp({ name: email.trim().split("@")[0].slice(0, 80), email, password });
    if (!result.success) {
      toast.error(/already registered/i.test(result.message) ? "이미 가입한 이메일입니다." : result.message);
      return;
    }
    toast.success(result.message);
    if (result.needsConfirmation) navigate("/login");
  };

  return (
    <AuthLayout>
      <Stack as="form" $gap={18} onSubmit={handleSubmit(submit)} noValidate>
        <Field>
          이메일
          <Input
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            aria-invalid={Boolean(errors.email)}
            {...register("email", {
              required: "이메일을 입력하세요.",
              pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "이메일 형식이 올바르지 않습니다." },
            })}
          />
          {errors.email && <ErrorText>{errors.email.message}</ErrorText>}
        </Field>
        <Field>
          비밀번호 (8자 이상)
          <Input
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            {...register("password", {
              required: "비밀번호를 입력하세요.",
              minLength: { value: 8, message: "비밀번호는 8자 이상으로 정하세요." },
            })}
          />
          {errors.password && <ErrorText>{errors.password.message}</ErrorText>}
        </Field>
        <Field>
          비밀번호 확인
          <Input
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirm)}
            {...register("confirm", {
              validate: (value) => value === watch("password") || "비밀번호가 서로 다릅니다.",
            })}
          />
          {errors.confirm && <ErrorText>{errors.confirm.message}</ErrorText>}
        </Field>
        <Button type="submit" $primary $block disabled={isSubmitting} style={{ marginTop: 12 }}>
          {isSubmitting ? "가입하는 중..." : "이메일로 가입하기"}
        </Button>
      </Stack>
      <SocialLoginButtons />
      <p style={{ marginTop: 22 }}>
        <TextButton as={Link} to="/login" $ink>
          이미 가입하셨나요? 로그인 →
        </TextButton>
      </p>
    </AuthLayout>
  );
}
