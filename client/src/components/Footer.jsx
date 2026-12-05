import React from "react";
import styled from "@emotion/styled";

// 화면 맨 아래: 글꼴 출처 표기
const Bar = styled.footer`
  max-width: 1480px;
  margin: 0 auto;
  padding: 20px var(--gutter) 36px;
  border-top: 1px solid var(--hair);
  color: var(--muted);
  font-size: 12px;
  line-height: 1.7;
  p + p {
    margin-top: 2px;
  }
`;

export default function Footer() {
  return (
    <Bar>
      <p>이 페이지에는 리디주식회사에서 제공한 리디바탕 글꼴이 사용되어 있습니다.</p>
      <p>책등 글자에는 (주)부크크에서 제공한 부크크 고딕 글꼴이 사용되어 있습니다.</p>
      <p>책 정보와 표지·책등 이미지의 출처는 예스24입니다.</p>
    </Bar>
  );
}
