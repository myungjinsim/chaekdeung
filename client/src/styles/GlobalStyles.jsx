import { Global, css } from "@emotion/react";

// 화면 전체의 바탕. 색은 책이 내고, 화면은 종이색과 먹색만 씁니다.
const styles = css`
  /* 제목용 RIDI바탕(굵기 하나)과 책등용 부크크고딕 Bold. 받은 파일을 고치지 않고 그대로 싣습니다. */
  @font-face {
    font-family: "RIDIBatang";
    src: url("/fonts/RIDIBatang.otf") format("opentype");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }
  @font-face {
    font-family: "Bookk Gothic";
    src: url("/fonts/BookkGothic_Bold.ttf") format("truetype");
    font-weight: 700;
    font-style: normal;
    font-display: swap;
  }
  :root {
    --paper: #ecebe6;
    --paper-deep: #e1dfd8;
    --ink: #151515;
    --muted: #6d6a63;
    --line: #151515;
    --hair: rgba(21, 21, 21, 0.16);
    --warn: #b3261e;
    --sans: "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
    /* 제목: RIDI바탕. 아직 내려받는 중이거나 실패하면 기기의 명조 계열로 보입니다. */
    --serif: "RIDIBatang", "AppleMyungjo", "Nanum Myeongjo", "Batang", serif;
    /* 책등 글자: 부크크고딕 Bold. 대체는 기기의 고딕입니다. */
    --spine: "Bookk Gothic", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
    --gutter: clamp(16px, 4vw, 56px);
  }
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }
  html {
    -webkit-text-size-adjust: 100%;
  }
  body {
    margin: 0;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--sans);
    font-size: 15px;
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
    /* RIDI바탕은 굵기가 하나입니다. 브라우저가 억지로 굵게·기울여 그리지 않게 합니다. */
    font-synthesis: none;
    word-break: keep-all;
    overflow-wrap: anywhere;
  }
  a {
    color: inherit;
    text-underline-offset: 3px;
  }
  button,
  input,
  textarea,
  select {
    font: inherit;
    color: inherit;
  }
  button {
    cursor: pointer;
  }
  h1,
  h2,
  h3,
  p {
    margin: 0;
  }
  :focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }
  ::selection {
    background: var(--ink);
    color: var(--paper);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  .Toastify__toast {
    border-radius: 0;
    font-family: var(--sans);
    font-size: 14px;
    color: var(--ink);
    box-shadow: none;
    border: 1.5px solid var(--ink);
  }
`;

export default function GlobalStyles() {
  return <Global styles={styles} />;
}
