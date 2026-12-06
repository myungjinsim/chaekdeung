import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { bookAPI, recommendationAPI, reviewAPI, spineAPI, userAPI } from "../../services/api";
import { Head, Screen, Tab, Tabs } from "../../components/ui";
import SpineTab from "./SpineTab";
import ReviewTab from "./ReviewTab";
import MemoTab from "./MemoTab";
import BookTab from "./BookTab";
import UserTab from "./UserTab";
import usePageTitle from "../../utils/usePageTitle";

// 관리자 화면: 책등 제보(승인·반려) / 감상평 / 추천 메모 / 책 / 회원.
// 여기서 보이는 버튼과 관계없이, 실제 권한은 서버(관리자 확인)와 DB(RLS 정책)가 다시 확인합니다.
export default function AdminPage() {
  usePageTitle("관리");
  const [tab, setTab] = useState("spines");
  // 탭마다 몇 건인지 함께 보여 줍니다(각 탭이 쓰는 것과 같은 요청이라 한 번만 받습니다).
  const spines = useQuery({ queryKey: ["admin-spines", "pending"], queryFn: () => spineAPI.list("pending") });
  const reviews = useQuery({ queryKey: ["admin-reviews"], queryFn: reviewAPI.recent });
  const memos = useQuery({ queryKey: ["admin-memos"], queryFn: recommendationAPI.all });
  const books = useQuery({ queryKey: ["admin-books", ""], queryFn: () => bookAPI.list({ sort: "recent", limit: 60 }) });
  const users = useQuery({ queryKey: ["admin-users"], queryFn: userAPI.all });
  const TABS = [
    ["spines", "책등 제보", spines.data?.length, SpineTab],
    ["reviews", "감상평", reviews.data?.length, ReviewTab],
    ["memos", "추천 메모", memos.data?.length, MemoTab],
    ["books", "책", books.data?.total, BookTab],
    ["users", "회원", users.data?.length, UserTab],
  ];
  const [, title, , Content] = TABS.find(([value]) => value === tab);
  return (
    <Screen>
      <Head label="관리" title={title}>
        <Tabs role="group" aria-label="관리 항목" style={{ marginTop: 26 }}>
          {TABS.map(([value, text, count]) => (
            <Tab key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>
              {text}
              {count !== undefined && ` ${count}`}
            </Tab>
          ))}
        </Tabs>
      </Head>
      <Content />
    </Screen>
  );
}
