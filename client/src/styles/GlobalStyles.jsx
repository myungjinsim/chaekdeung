import { Global, css } from "@emotion/react";
import theme from "./theme";

const { color, font, size, layout, motion } = theme;

// 테마 값을 CSS 변수로 내보내고, 화면 전체의 바탕을 정합니다.
const styles = css`
  /* 제목용 리디바탕(굵기 하나)과 책등용 부크크 고딕 Bold. 받은 파일을 고치지 않고 그대로 싣습니다. */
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
    --bg: ${color.bg};
    --ink: ${color.ink};
    --muted: ${color.muted};
    --accent: ${color.accent};
    --hairline: ${color.hairline};
    --plate: ${color.plate};
    --plate-reading: ${color.plateReading};
    --plate-line: ${color.plateLine};
    --plate-ink: ${color.plateInk};
    --drawer: ${color.drawer};
    --veil: ${color.veil};
    --font-title: ${font.title};
    --font-spine: ${font.spine};
    --font-ui: ${font.ui};
    --side: ${layout.side}px;
    --ease: ${motion.ease};
    --tabbar: 0px;
  }
  @media (max-width: ${layout.mobile}px) {
    :root {
      --side: ${layout.sideMobile}px;
      --tabbar: ${layout.tabbar}px;
    }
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
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-ui);
    font-size: ${size.text}px;
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
    /* 리디바탕은 굵기가 하나입니다. 브라우저가 억지로 굵게·기울여 그리지 않게 합니다. */
    font-synthesis: none;
    word-break: keep-all;
    overflow-wrap: anywhere;
    overflow-x: hidden;
    /* 휴대폰에서는 화면 아래에 고정된 탭이 내용을 가리지 않게 그만큼 비워 둡니다(넓은 화면에서는 0). */
    padding-bottom: var(--tabbar);
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  button,
  input,
  textarea,
  select {
    font: inherit;
    color: inherit;
    border-radius: 0;
  }
  button {
    cursor: pointer;
  }
  h1,
  h2,
  h3,
  p,
  dl,
  dd,
  figure,
  blockquote {
    margin: 0;
  }
  ul,
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  :focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }
  ::selection {
    background: var(--ink);
    color: var(--bg);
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
    font-family: var(--font-ui);
    font-size: ${size.small}px;
    color: var(--bg);
    background: var(--ink);
    box-shadow: none;
  }
  .Toastify__close-button {
    color: var(--bg);
  }
`;

export default function GlobalStyles() {
  return <Global styles={styles} />;
}
