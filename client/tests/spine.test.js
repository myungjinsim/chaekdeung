import { test } from "node:test";
import assert from "node:assert/strict";
import { fillOf, formatShelfCode, inkOn, parseShelfCode, spineLayout } from "../src/utils/spine.js";

const book = {
  id: 1,
  goodsNo: 108422348,
  title: "채식주의자",
  heightMm: 194,
  widthMm: 128,
  thicknessMm: 20,
  pageCount: 276,
  hasSpine: false,
  color: "#537aba",
};

test("같은 책은 언제 그려도 같은 두께·높이·기울기가 나온다", () => {
  assert.deepEqual(spineLayout(book, 440), spineLayout({ ...book }, 440));
});

test("두꺼운 책이 얇은 책보다 넓고, 큰 판형이 작은 판형보다 높다", () => {
  const thin = spineLayout({ ...book, thicknessMm: 8 }, 440);
  const thick = spineLayout({ ...book, thicknessMm: 40 }, 440);
  assert.ok(thick.width > thin.width);
  const small = spineLayout({ ...book, heightMm: 170 }, 440);
  const large = spineLayout({ ...book, heightMm: 250 }, 440);
  assert.ok(large.height > small.height);
  assert.ok(large.height <= 440);
});

test("책등 사진이 있으면 사진의 가로세로 비율로 너비를 정한다", () => {
  const layout = spineLayout({ ...book, hasSpine: true, spineWidthPx: 127, spineHeightPx: 1200 }, 440);
  assert.equal(layout.width, Math.round((layout.height * 127) / 1200));
});

test("쪽수도 크기도 없는 책은 책 번호로 정한 값이 나오고 범위를 벗어나지 않는다", () => {
  const layout = spineLayout({ id: 7, goodsNo: 123, title: "제목", hasSpine: false, color: "#d9432f" }, 440);
  assert.ok(layout.width >= 20 && layout.width <= 96);
  assert.ok(layout.height >= 440 * 0.62 && layout.height <= 440);
});

test("다 읽은 책만 색(책등 사진)이 채워지고, 읽을 책·읽는 중은 회색 판 그대로다", () => {
  assert.equal(fillOf("to_read"), 0);
  assert.equal(fillOf("reading"), 0);
  assert.equal(fillOf("done"), 100);
  assert.equal(fillOf(undefined), 100);
});

test("밝은 색 위에는 검은 글자, 어두운 색 위에는 흰 글자를 쓴다", () => {
  assert.equal(inkOn("#fdc843"), "#151515");
  assert.equal(inkOn("#103959"), "#ffffff");
  assert.equal(inkOn("잘못된 값"), "#ffffff");
});

test("책장 코드는 공백·하이픈·소문자를 정리하고, 형식이 다르면 받지 않는다", () => {
  assert.equal(parseShelfCode(" nwrh-4a2a "), "NWRH4A2A");
  assert.equal(formatShelfCode("NWRH4A2A"), "NWRH-4A2A");
  for (const wrong of ["", "ABC", "NWRH4A2A9", "NWRH4A1A", "NWRH4AOA", "../../etc", null])
    assert.equal(parseShelfCode(wrong), null);
});
