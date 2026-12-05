import React from "react";
import { TopBooks, TopReviews } from "../components/Tops";
import { Display, Eyebrow, Page, SectionTitle } from "../components/ui";

// 인기 TOP: 가장 많은 책장에 꽂힌 책과, 좋아요를 가장 많이 받은 감상평.
export default function PopularPage() {
  return (
    <Page>
      <Eyebrow>인기</Eyebrow>
      <Display>많이 꽂히고, 많이 공감받은</Display>
      <section style={{ marginTop: 48 }} aria-labelledby="popular-books">
        <SectionTitle id="popular-books">가장 많이 꽂힌 책 TOP 20</SectionTitle>
        <TopBooks limit={20} />
      </section>
      <section style={{ marginTop: 80, maxWidth: 900 }} aria-labelledby="popular-reviews">
        <SectionTitle id="popular-reviews" style={{ marginBottom: 16 }}>
          좋아요 많은 감상평 TOP 10
        </SectionTitle>
        <TopReviews limit={10} />
      </section>
    </Page>
  );
}
