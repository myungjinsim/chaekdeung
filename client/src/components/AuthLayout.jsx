import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import { useQuery } from "@tanstack/react-query";
import { shelfAPI } from "../services/api";
import theme from "../styles/theme";
import { spineLayout } from "../utils/spine";
import useShelfScale from "../utils/useShelfScale";
import { PlainHeader } from "./Header";
import Spine from "./shelf/Spine";
import { Baseline, Screen, Title, mobile } from "./ui";

// 로그인·회원가입 화면의 틀: 왼쪽에 큰 문장과 입력 폼, 오른쪽에는 누군가의 책장이 선반 선 위에 서 있습니다.
// 이 두 화면에는 위쪽 메뉴를 두지 않습니다.
const { shelf: S, size } = theme;

const Stage = styled.div`
  position: relative;
  flex: 1;
  padding: 80px var(--side) 48px;
  ${mobile} {
    padding-top: 24px;
  }
`;
const Form = styled.div`
  position: relative;
  z-index: 1;
  width: min(100%, 360px);
  margin-top: 40px;
`;
// 오른쪽 책장: 화면 오른쪽 끝을 넘어가도록 두고 넘친 부분은 잘라 냅니다.
const SampleShelf = styled.div`
  position: absolute;
  left: max(600px, 41.5%);
  right: 0;
  bottom: 0;
  display: flex;
  align-items: flex-end;
  gap: ${S.gap}px;
  overflow: hidden;
  pointer-events: none;
  @media (max-width: 1000px) {
    display: none;
  }
`;

export default function AuthLayout({ children }) {
  const scale = useShelfScale();
  // 보여 줄 책장 하나(누구나 볼 수 있는 무작위 책장)
  const { data: shelf } = useQuery({ queryKey: ["sample-shelf"], queryFn: () => shelfAPI.random(), staleTime: Infinity, retry: false });
  const books = useMemo(() => (shelf?.items ?? []).slice(0, 24), [shelf]);
  return (
    <>
      <PlainHeader />
      <Screen>
        <Stage>
          <Title style={{ lineHeight: 1.28, position: "relative", zIndex: 1 }}>
            서가를 거닐다
            <br />
            끌리는 책을 뽑아 보세요
          </Title>
          <p style={{ marginTop: 24, fontSize: size.text }}>말 대신 책장으로 취향을 나누는 독서 기록</p>
          <Form>{children}</Form>
          <SampleShelf aria-hidden="true">
            {books.map((item) => (
              <Spine key={item.id} as="span" book={item.book} layout={spineLayout(item.book, scale)} fill={100} style={{ flex: "none" }} />
            ))}
          </SampleShelf>
        </Stage>
        <Baseline left="로그인하지 않아도 책장은 구경할 수 있습니다" right={<Link to="/">둘러보기 →</Link>} />
      </Screen>
    </>
  );
}
