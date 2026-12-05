import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { userAPI } from "../services/api";
import { authService } from "../services/auth";
import { authConfigured } from "../config/supabase";
import { Button, Muted, Stack, TextButton } from "./ui";

// Google·네이버 로그인 버튼. 서버가 알려 준 "지금 쓸 수 있는 로그인 방식"만 켭니다.
const PROVIDERS = [
  { key: "google", label: "Google" },
  { key: "naver", label: "네이버" },
];

export default function SocialLoginButtons() {
  const [redirecting, setRedirecting] = useState(null);
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["auth-providers"],
    queryFn: userAPI.providers,
    staleTime: 60_000,
    retry: false,
  });
  const providers = data;
  const login = async (provider) => {
    setRedirecting(provider);
    try {
      await authService.socialLogin(provider);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRedirecting(null);
    }
  };
  return (
    <Stack as="section" $gap={10} aria-label="다른 계정으로 로그인" style={{ marginTop: 12 }}>
      {PROVIDERS.map(({ key, label }) => {
        const ready = authConfigured && !isError && providers?.[key]?.enabled === true;
        const busy = redirecting !== null && redirecting === providers?.[key]?.provider;
        return (
          <Stack key={key} $gap={4}>
            <Button type="button" $block disabled={!ready || Boolean(redirecting)} onClick={() => login(providers[key].provider)} aria-busy={busy}>
              {busy ? "로그인 화면으로 이동 중..." : `${label}로 계속하기`}
            </Button>
            {!isPending && !isError && !ready && <Muted $small>{label} 로그인은 아직 연결되지 않았습니다.</Muted>}
          </Stack>
        );
      })}
      <div aria-live="polite">
        {isPending && <Muted $small>다른 계정 로그인 상태를 확인하고 있습니다.</Muted>}
        {isError && (
          <Muted $small>
            다른 계정 로그인 상태를 확인하지 못했습니다. 이메일로 로그인하거나{" "}
            <TextButton type="button" $ink disabled={isFetching} onClick={() => refetch()} style={{ fontSize: "inherit" }}>
              다시 확인
            </TextButton>
            해 주세요.
          </Muted>
        )}
      </div>
    </Stack>
  );
}
