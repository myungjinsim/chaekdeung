import React, { useState } from "react";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { authAPIService } from "../services/authApi";
import { authConfigured } from "../config/supabase";
import { TextButton } from "./ui";

const Container = styled.section`
  display: grid;
  gap: 10px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1.5px solid var(--ink);
`;
const ProviderButton = styled.button`
  min-height: 46px;
  width: 100%;
  padding: 10px 16px;
  border: 1.5px solid ${(props) => (props.$kind === "naver" ? "#03a94d" : "var(--ink)")};
  border-radius: 0;
  background: ${(props) => (props.$kind === "naver" ? "#03a94d" : "#fff")};
  color: ${(props) => (props.$kind === "naver" ? "#fff" : "var(--ink)")};
  font-weight: 700;
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;
const Message = styled.p`
  color: var(--muted);
  font-size: 13px;
`;

// Google·네이버 로그인 버튼. 서버가 알려 준 "지금 쓸 수 있는 로그인 방식"만 켭니다.
export default function SocialLoginButtons() {
  const [redirecting, setRedirecting] = useState(null);
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["auth-providers"],
    queryFn: authAPIService.getProviders,
    staleTime: 60_000,
    retry: false,
  });
  const providers = data?.data;
  const login = async (provider) => {
    setRedirecting(provider);
    try {
      await authAPIService.socialLogin(provider);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRedirecting(null);
    }
  };
  return (
    <Container aria-label="소셜 로그인">
      <Message>또는 다른 계정으로 로그인</Message>
      {[
        { key: "google", label: "Google" },
        { key: "naver", label: "네이버" },
      ].map(({ key, label }) => {
        const ready = authConfigured && !isError && providers?.[key]?.enabled === true;
        return (
          <div key={key}>
            <ProviderButton
              type="button"
              $kind={key}
              disabled={!ready || Boolean(redirecting)}
              onClick={() => login(providers[key].provider)}
              aria-busy={redirecting === providers?.[key]?.provider}
            >
              {redirecting === providers?.[key]?.provider ? "로그인 화면으로 이동 중..." : `${label}로 로그인`}
            </ProviderButton>
            {!isPending && !isError && !ready && <Message>{label} 로그인은 아직 연결되지 않았습니다.</Message>}
          </div>
        );
      })}
      <div aria-live="polite">
        {isPending && <Message>소셜 로그인 상태를 확인하고 있습니다.</Message>}
        {isError && (
          <Message>
            소셜 로그인 상태를 확인하지 못했습니다. 이메일로 로그인하거나{" "}
            <TextButton type="button" disabled={isFetching} onClick={() => refetch()}>
              다시 확인
            </TextButton>
            해 주세요.
          </Message>
        )}
      </div>
    </Container>
  );
}
