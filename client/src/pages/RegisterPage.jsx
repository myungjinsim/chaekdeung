import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import SocialLoginButtons from "../components/SocialLoginButtons";
import { Button, ErrorText, Field, Input, Narrow, SectionTitle } from "../components/ui";

export default function RegisterPage() {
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

  const submit = async ({ name, email, password }) => {
    const result = await signUp({ name, email, password });
    if (!result.success) {
      toast.error(/already registered/i.test(result.message) ? "이미 가입한 이메일입니다." : result.message);
      return;
    }
    toast.success(result.message);
    if (result.needsConfirmation) navigate("/login");
  };

  return (
    <Narrow>
      <SectionTitle as="h1" style={{ margin: "24px 0 8px" }}>
        회원가입
      </SectionTitle>
      <p style={{ color: "var(--muted)", marginBottom: 28, fontSize: 14 }}>
        가입하면 내 책장이 만들어집니다. 책장은 누구나 읽기 전용으로 볼 수 있습니다.
      </p>
      <form onSubmit={handleSubmit(submit)} style={{ display: "grid", gap: 20 }} noValidate>
        <Field>
          닉네임
          <Input
            autoComplete="nickname"
            aria-invalid={Boolean(errors.name)}
            {...register("name", {
              required: "닉네임을 입력하세요.",
              maxLength: { value: 80, message: "닉네임은 80자까지 쓸 수 있습니다." },
              validate: (value) => value.trim().length > 0 || "닉네임을 입력하세요.",
            })}
          />
          {errors.name && <ErrorText>{errors.name.message}</ErrorText>}
        </Field>
        <Field>
          이메일
          <Input
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register("email", {
              required: "이메일을 입력하세요.",
              pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "이메일 형식이 올바르지 않습니다." },
            })}
          />
          {errors.email && <ErrorText>{errors.email.message}</ErrorText>}
        </Field>
        <Field>
          비밀번호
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
        <Button type="submit" $solid disabled={isSubmitting}>
          {isSubmitting ? "가입하는 중..." : "가입하기"}
        </Button>
      </form>
      <SocialLoginButtons />
      <p style={{ marginTop: 24, fontSize: 14 }}>
        이미 가입하셨나요? <Link to="/login">로그인</Link>
      </p>
    </Narrow>
  );
}
