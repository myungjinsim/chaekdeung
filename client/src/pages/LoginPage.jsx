import React, { useEffect } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import SocialLoginButtons from "../components/SocialLoginButtons";
import AuthLayout from "../components/AuthLayout";
import { Button, ErrorText, Field, Input, Stack, TextButton } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

export default function LoginPage() {
  usePageTitle("로그인");
  const { login, isAuthenticated, authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();
  const target = location.state?.from?.pathname ?? "/my";

  useEffect(() => {
    if (isAuthenticated) navigate(target, { replace: true });
  }, [isAuthenticated, navigate, target]);
  useEffect(() => {
    const message = params.get("error");
    if (message) toast.error(message);
  }, [params]);

  const submit = async (values) => {
    const result = await login(values);
    if (!result.success) toast.error(loginMessage(result.message));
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
            {...register("email", { required: "이메일을 입력하세요." })}
          />
          {errors.email && <ErrorText>{errors.email.message}</ErrorText>}
        </Field>
        <Field>
          비밀번호
          <Input
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            {...register("password", { required: "비밀번호를 입력하세요." })}
          />
          {errors.password && <ErrorText>{errors.password.message}</ErrorText>}
        </Field>
        {authError && <ErrorText role="alert">{authError}</ErrorText>}
        <Button type="submit" $primary $block disabled={isSubmitting} style={{ marginTop: 12 }}>
          {isSubmitting ? "로그인 중..." : "이메일로 로그인"}
        </Button>
      </Stack>
      <SocialLoginButtons />
      <p style={{ marginTop: 22 }}>
        <TextButton as={Link} to="/register" $ink>
          처음이신가요? 이메일로 가입하기 →
        </TextButton>
      </p>
    </AuthLayout>
  );
}

// Supabase Auth의 영어 안내를 한국어로 바꿉니다.
function loginMessage(message) {
  if (/invalid login credentials/i.test(message)) return "이메일 또는 비밀번호가 맞지 않습니다.";
  if (/email not confirmed/i.test(message)) return "가입 확인 메일의 링크를 먼저 눌러 주세요.";
  return message;
}
