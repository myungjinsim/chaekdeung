import React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { shelfAPI } from "../services/api";
import ShelfView from "../components/ShelfView";
import { Baseline, Fill, Head, Notice, Screen, TextButton } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

const MEMBER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// /shelf/<회원 ID>: 다른 회원의 책장. 모든 책장은 공개이고 비회원도 읽기 전용으로 볼 수 있습니다.
export default function SharedShelfPage() {
  const { userId } = useParams();
  const { user, loading } = useAuth();
  const valid = MEMBER_ID.test(userId ?? "");
  const { data: shelf, isPending, isError, refetch } = useQuery({
    queryKey: ["shared-shelf", userId, user?.id ?? "guest"],
    queryFn: () => shelfAPI.byOwner(userId),
    enabled: valid && !loading,
    retry: false,
  });
  usePageTitle(shelf?.ownerName ? `${shelf.ownerName}의 책장` : "");
  const other = (
    <TextButton as={Link} to="/">
      다른 책장 →
    </TextButton>
  );

  if (valid && (isPending || loading))
    return (
      <Screen>
        <Notice role="status">책장을 여는 중...</Notice>
        <Fill />
        <Baseline />
      </Screen>
    );
  if (!valid || isError)
    return (
      <Screen>
        <Head label="책장" title="책장을 찾을 수 없습니다" />
        <Notice>주소를 다시 확인해 주세요.</Notice>
        <Fill />
        <Baseline right={other} />
      </Screen>
    );
  return (
    <Screen>
      <ShelfView shelf={shelf} variant="visit" onChanged={refetch} rightNote={other} />
    </Screen>
  );
}
