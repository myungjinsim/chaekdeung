import theme from "../styles/theme.js";

// 책등의 치수를 정하는 계산입니다. 색과 글꼴 같은 디자인 값은 styles/theme.js에 있습니다.
// 같은 책은 언제 그려도 같은 크기가 나오도록, 모자란 값은 무작위 대신 책 번호에서 뽑습니다.
const S = theme.shelf;

export function hash(value) {
  let result = 2166136261;
  for (const char of String(value)) {
    result ^= char.codePointAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// 색 위에 얹을 글자색(밝은 색에는 검정, 어두운 색에는 흰색)
export function inkOn(color) {
  const value = /^#[0-9a-f]{6}$/i.test(color ?? "") ? color : "#888888";
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const linear = (channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return luminance > 0.42 ? "#111111" : "#ffffff";
}

// 읽기 상태 → 책등 사진(또는 대표색)이 차오른 높이(%). 다 읽은 책만 채워집니다.
// (읽을 책과 읽는 중은 판으로 보이고, 판의 색으로 둘을 가릅니다: 무채색 / 연한 모래색)
export function fillOf(status) {
  return status === "to_read" || status === "reading" ? 0 : 100;
}

export const STATUS_LABEL = { to_read: "읽을 책", reading: "읽는 중", done: "다 읽음" };
// 남의 책장에서 책을 뽑았을 때 그 책이 주인에게 어떤 책인지 한 줄로 풀어 씁니다("OO 님이 다 읽은 책").
const STATUS_PHRASE = { to_read: "읽으려고 꽂아 둔 책", reading: "읽고 있는 책", done: "다 읽은 책" };
export function ownerStatusLine(ownerName, status) {
  const phrase = STATUS_PHRASE[status];
  if (!phrase) return "";
  return ownerName ? `${ownerName} 님이 ${phrase}` : phrase;
}

// 예스24의 저자 표기("유발 하라리 저/ 조현욱 역/ 이태수 감수")에서 첫 저자의 이름만 남깁니다.
export function authorName(author) {
  return String(author ?? "")
    .split("/")[0]
    .trim()
    .replace(/\s*(공?저|편저|원저|글|그림|글그림|글·그림|지음|엮음|편)$/, "");
}
// "저자 · 출판사 · 쪽수" 한 줄
export function metaLine(book, extra = []) {
  return [authorName(book.author), book.publisher, ...extra, book.pageCount ? `${book.pageCount}쪽` : null]
    .filter(Boolean)
    .join(" · ");
}

// 책 한 권의 책등 치수. pxPerMm은 실제 책 1mm를 화면의 몇 px로 그릴지입니다(기본 2.3).
//   높이: 실제 책 높이(mm) × pxPerMm. 너무 작거나 큰 책은 범위 안으로 맞춥니다.
//   폭: 책등 사진이 있으면 사진의 비율, 없으면 실제 두께(mm) → 쪽수 → 책 번호 순서로 정합니다.
export function spineLayout(book, pxPerMm = S.pxPerMm) {
  const seed = hash(`${book.goodsNo ?? "r"}-${book.id}`);
  const ratio = pxPerMm / S.pxPerMm;
  const heightMm = clamp(book.heightMm ?? 188 + ((seed >>> 3) % 30), S.minMm, S.maxMm);
  const height = Math.round(heightMm * pxPerMm);

  let width;
  if (book.hasSpine && book.spineWidthPx && book.spineHeightPx) {
    width = (height * book.spineWidthPx) / book.spineHeightPx;
  } else {
    const thicknessMm = book.thicknessMm ?? (book.pageCount ? book.pageCount * 0.062 + 4 : 14 + ((seed >>> 7) % 14));
    width = thicknessMm * pxPerMm;
  }
  width = Math.round(clamp(width, S.minWidth * ratio, 130 * ratio));

  // 제목 글자 크기(책등 사진이 없을 때): 폭의 절반쯤, 제목이 길면 높이에 들어가도록 줄입니다.
  const length = Math.max([...book.title].length, 1);
  const fontSize = Math.round(clamp(Math.min(width * 0.5, (height - 44 * ratio) / length), 11 * ratio, 30 * ratio) * 10) / 10;

  // 뽑았을 때 나오는 표지의 폭
  const coverRatio = book.widthMm && book.heightMm ? clamp(book.widthMm / book.heightMm, 0.5, 0.86) : 0.68;
  const coverWidth = Math.round(height * coverRatio);

  return { width, height, fontSize, coverWidth, ink: inkOn(book.color) };
}
// 뽑은 책의 펼친 면이 차지하는 폭(책등 오른쪽부터 정보 열 끝까지)
export const pulledWidth = (layout) => S.coverGap + layout.coverWidth + S.infoGap + S.infoWidth;
