import React from "react";
import styled from "@emotion/styled";
import { TopBooks, TopReviews } from "../components/Tops";
import { Baseline, Head, Label, Screen, mobile } from "../components/ui";
import usePageTitle from "../utils/usePageTitle";

// 인기 TOP: 가장 많은 책장에 꽂힌 책과, 좋아요를 가장 많이 받은 감상평.
const Columns = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 96px;
  padding: 44px var(--side) 64px;
  ${mobile} {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export default function PopularPage() {
  usePageTitle("인기 책과 감상평");
  return (
    <Screen>
      <Head label="인기" title="많이 꽂히고, 많이 공감받은" />
      <Columns>
        <section aria-labelledby="popular-books">
          <Label as="h2" id="popular-books" style={{ marginBottom: 14 }}>
            많이 꽂힌 책 20
          </Label>
          <TopBooks limit={20} />
        </section>
        <section aria-labelledby="popular-reviews">
          <Label as="h2" id="popular-reviews" style={{ marginBottom: 20 }}>
            좋아요 많은 감상평 10
          </Label>
          <TopReviews limit={10} />
        </section>
      </Columns>
      <Baseline left="책장에 꽂힌 수와 감상평이 받은 좋아요로 셉니다" />
    </Screen>
  );
}
