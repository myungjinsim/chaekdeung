// 책등의 모양을 정하는 계산입니다.
// 같은 책은 언제 그려도 같은 두께·높이·기울기·글꼴이 나오도록, 무작위 대신 책 번호에서 값을 뽑습니다.

export function hash(value) {
  let result = 2166136261;
  for (const char of String(value)) {
    result ^= char.codePointAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// 안 읽은 책(읽을 책·읽는 중)의 책등: 밝은 회색 판에 가는 테두리, 제목만 얹습니다.
// 실제 책등 사진이 있어도 안 읽은 동안에는 쓰지 않습니다.
export const PLATE = { background: "#e3e2dc", border: "#bcbab3", ink: "#4a4843" };

// 책등 글자는 모두 부크크고딕 Bold입니다. 책마다 자간과 크기만 조금씩 달리해 단조롭지 않게 합니다.
const SPINE_FAMILY = "var(--spine)";
export const FONTS = [
  { family: SPINE_FAMILY, weight: 700, spacing: "-0.01em", scale: 1.08 },
  { family: SPINE_FAMILY, weight: 700, spacing: "0.04em", scale: 1 },
  { family: SPINE_FAMILY, weight: 700, spacing: "0.16em", scale: 0.9 },
  { family: SPINE_FAMILY, weight: 700, spacing: "0.01em", scale: 1.16 },
];

// 색 위에 얹을 글자색(밝은 색에는 검정, 어두운 색에는 흰색)
export function inkOn(color) {
  const value = /^#[0-9a-f]{6}$/i.test(color ?? "") ? color : "#888888";
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const linear = (channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return luminance > 0.42 ? "#151515" : "#ffffff";
}

// 읽기 상태 → 색(또는 책등 사진)이 차오른 높이(%). 다 읽은 책만 채워집니다.
export function fillOf(status) {
  if (status === "to_read" || status === "reading") return 0;
  return 100; // 다 읽음, 또는 상태가 없는 둘러보기용 책장
}

export const STATUS_LABEL = { to_read: "읽을 책", reading: "읽는 중", done: "다 읽음" };

// 책 한 권의 책등 치수와 모양. shelfHeight는 선반 한 칸의 높이(px)입니다.
export function spineLayout(book, shelfHeight) {
  const seed = hash(`${book.goodsNo ?? "r"}-${book.id}`);
  // 높이: 판형(세로 mm)에서. 없으면 책 번호에서 정합니다.
  const tallness = book.heightMm
    ? clamp((book.heightMm - 150) / 110, 0, 1)
    : 0.25 + ((seed >>> 3) % 60) / 100;
  const height = Math.round(shelfHeight * (0.62 + 0.38 * tallness));

  // 두께: 책등 사진이 있으면 사진 비율, 없으면 실제 두께(mm) → 쪽수 → 책 번호 순서로 정합니다.
  let width;
  if (book.hasSpine && book.spineWidthPx && book.spineHeightPx) {
    width = clamp((height * book.spineWidthPx) / book.spineHeightPx, 18, 110);
  } else {
    const thickness = book.thicknessMm ?? (book.pageCount ? book.pageCount * 0.062 + 4 : null);
    const pxPerMm = book.heightMm ? height / book.heightMm : shelfHeight / 250;
    width = thickness ? clamp(thickness * pxPerMm * 1.3, 20, 96) : 22 + ((seed >>> 7) % 31);
  }
  width = Math.round(width);

  // 아홉 권에 한 권쯤은 살짝 기울어 있습니다(너무 두꺼운 책은 세워 둡니다).
  const tilt = seed % 9 === 0 && width < 64 ? [-4, -3, 3, 4][(seed >>> 9) % 4] : 0;
  const font = FONTS[(seed >>> 11) % FONTS.length];

  // 제목 글자 크기: 책등 너비에 맞추되, 제목이 길면 높이에 들어가도록 줄입니다.
  // (부크크고딕 Bold가 가늘어 보여 너비의 0.6배까지 키웁니다.)
  const length = Math.max([...book.title].length, 1);
  const room = height - 26;
  const fontSize = Math.round(clamp(Math.min(width * 0.6 * font.scale, (room / length) * 1.02), 9.5, 34) * 10) / 10;

  // 펼쳤을 때 나오는 표지의 너비
  const coverRatio = book.widthMm && book.heightMm ? clamp(book.widthMm / book.heightMm, 0.5, 0.86) : 0.68;
  const coverWidth = Math.round(height * coverRatio);

  return { width, height, tilt, font, fontSize, coverWidth, ink: inkOn(book.color) };
}

// 책장 코드를 "ABCD-2345" 모양으로 보여 줍니다.
export function formatShelfCode(code) {
  const value = String(code ?? "");
  return value.length === 8 ? `${value.slice(0, 4)}-${value.slice(4)}` : value;
}
// 입력한 코드를 정리합니다(공백·하이픈 제거, 대문자). 형식이 다르면 null.
export function parseShelfCode(input) {
  const value = String(input ?? "").replace(/[\s-]/g, "").toUpperCase();
  return /^[2-9A-HJ-NP-Z]{8}$/.test(value) ? value : null;
}
