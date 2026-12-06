import { test } from "node:test";
import assert from "node:assert/strict";
import { authorName, fillOf, inkOn, metaLine, ownerStatusLine, spineLayout } from "../src/utils/spine.js";

const book = {
  id: 1,
  goodsNo: 108422348,
  title: "채식주의자",
  author: "한강 저",
  publisher: "창비",
  heightMm: 194,
  widthMm: 128,
  thicknessMm: 20,
  pageCount: 276,
  hasSpine: false,
  color: "#537aba",
};

test("같은 책은 언제 그려도 같은 크기가 나오고, 기울기 값은 없다", () => {
  assert.deepEqual(spineLayout(book), spineLayout({ ...book }));
  assert.equal("tilt" in spineLayout(book), false);
});

test("책등 높이는 실제 책 높이(mm) × 2.3px이고, 범위를 벗어난 책은 409~518px 안으로 맞춘다", () => {
  assert.equal(spineLayout(book).height, Math.round(194 * 2.3));
  assert.equal(spineLayout({ ...book, heightMm: 120 }).height, 409);
  assert.equal(spineLayout({ ...book, heightMm: 300 }).height, 518);
});

test("책등 사진이 있으면 사진의 가로세로 비율로 폭을 정하고, 최소 26px이다", () => {
  const layout = spineLayout({ ...book, hasSpine: true, spineWidthPx: 127, spineHeightPx: 1200 });
  assert.equal(layout.width, Math.round((layout.height * 127) / 1200));
  assert.equal(spineLayout({ ...book, hasSpine: true, spineWidthPx: 20, spineHeightPx: 1200 }).width, 26);
});

test("책등 사진이 없으면 두꺼운 책이 얇은 책보다 넓다", () => {
  const thin = spineLayout({ ...book, thicknessMm: 8 });
  const thick = spineLayout({ ...book, thicknessMm: 40 });
  assert.ok(thick.width > thin.width);
  assert.equal(thick.width, Math.round(40 * 2.3));
});

test("쪽수도 크기도 없는 책은 책 번호로 정한 값이 나오고 범위를 벗어나지 않는다", () => {
  const layout = spineLayout({ id: 7, goodsNo: 123, title: "제목", hasSpine: false, color: "#d9432f" });
  assert.ok(layout.width >= 26 && layout.width <= 130);
  assert.ok(layout.height >= 409 && layout.height <= 518);
});

test("배율을 줄이면(작은 선반, 낮은 화면) 높이와 폭이 같은 비율로 줄어든다", () => {
  const normal = spineLayout(book);
  const small = spineLayout(book, 2.3 * 0.455);
  assert.ok(Math.abs(small.height - normal.height * 0.455) <= 1);
  assert.ok(small.width < normal.width);
  assert.ok(small.fontSize < normal.fontSize);
});

test("다 읽은 책만 채워지고, 읽을 책·읽는 중은 무채색 판 그대로다", () => {
  assert.equal(fillOf("to_read"), 0);
  assert.equal(fillOf("reading"), 0);
  assert.equal(fillOf("done"), 100);
  assert.equal(fillOf(undefined), 100);
});

test("밝은 색 위에는 검은 글자, 어두운 색 위에는 흰 글자를 쓴다", () => {
  assert.equal(inkOn("#fdc843"), "#111111");
  assert.equal(inkOn("#103959"), "#ffffff");
  assert.equal(inkOn("잘못된 값"), "#ffffff");
});

test("저자 표기에서 첫 저자의 이름만 남긴다", () => {
  assert.equal(authorName("유발 하라리 저/ 조현욱 역/ 이태수 감수"), "유발 하라리");
  assert.equal(authorName("루리 글그림"), "루리");
  assert.equal(authorName(""), "");
  assert.equal(metaLine(book), "한강 · 창비 · 276쪽");
});

test("남의 책장에서 뽑은 책은 주인에게 어떤 책인지 문장으로 풀어 쓴다", () => {
  assert.equal(ownerStatusLine("느린책갈피", "done"), "느린책갈피 님이 다 읽은 책");
  assert.equal(ownerStatusLine("느린책갈피", "reading"), "느린책갈피 님이 읽고 있는 책");
  assert.equal(ownerStatusLine("느린책갈피", "to_read"), "느린책갈피 님이 읽으려고 꽂아 둔 책");
  // 주인의 이름을 모르면 책의 상태만, 모르는 상태면 아무 말도 하지 않는다
  assert.equal(ownerStatusLine("", "done"), "다 읽은 책");
  assert.equal(ownerStatusLine("느린책갈피", "unknown"), "");
});
