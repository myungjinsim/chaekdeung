import { test } from "node:test";
import assert from "node:assert/strict";
import theme from "../src/styles/theme.js";
import { shareFileName, shareLayout, sharePages } from "../src/utils/shareCard.js";

const C = theme.share;
const INNER = C.width - C.side * 2;
// 책장에 꽂힌 책 n권(높이·두께·상태가 조금씩 다름)
const shelfOf = (count) =>
  Array.from({ length: count }, (_unused, index) => ({
    id: index + 1,
    status: ["done", "to_read", "reading", "done"][index % 4],
    book: {
      id: index + 1,
      goodsNo: 1000 + index,
      title: `책 제목 ${index + 1}`,
      heightMm: 188 + (index % 5) * 8,
      thicknessMm: 14 + (index % 6) * 4,
      hasSpine: index % 4 === 0,
      spineUrl: index % 4 === 0 ? `https://image.example/${index}` : "",
      spineWidthPx: 90,
      spineHeightPx: 1200,
      color: "#537aba",
    },
  }));
const rightEdge = (row) => {
  const last = row.books[row.books.length - 1];
  return last.x + last.width;
};

test("책 19권은 한 줄에 서고, 줄의 폭이 그림 안쪽 폭(968px)을 넘지 않으면서 거의 채운다", () => {
  const layout = shareLayout(shelfOf(19));
  assert.equal(layout.width, 1080);
  assert.equal(layout.rows.length, 1);
  const [row] = layout.rows;
  assert.equal(row.books[0].x, C.side);
  assert.ok(rightEdge(row) <= C.side + INNER);
  assert.ok(rightEdge(row) >= C.side + INNER - 19 * 3, "남는 폭은 책마다 3px 이하");
  // 책은 순서 그대로, 4px 간격으로, 선반 선 위에 아래를 맞춰 선다
  row.books.forEach((spot, index) => {
    assert.equal(spot.key, index + 1);
    assert.equal(spot.y + spot.height, row.lineY);
    if (index > 0) assert.equal(spot.x, row.books[index - 1].x + row.books[index - 1].width + theme.shelf.gap);
  });
  // 가장 높은 책 위 여백 95px, 선 3px, 선 아래 110px
  const tallest = Math.max(...row.books.map((spot) => spot.height));
  assert.equal(row.lineY, C.top + tallest);
  assert.equal(layout.height, C.top + tallest + C.line + C.foot);
});

test("책이 적으면 가장 높은 책등이 520px을 넘지 않게 멈추고 왼쪽부터 선다", () => {
  const layout = shareLayout(shelfOf(3));
  const [row] = layout.rows;
  const tallest = Math.max(...row.books.map((spot) => spot.height));
  assert.ok(tallest <= C.maxSpine && tallest >= C.maxSpine - 6, `가장 높은 책등 ${tallest}px`);
  assert.equal(row.books[0].x, C.side);
  assert.ok(rightEdge(row) < C.side + INNER / 2);
});

test("책이 많아 배율이 0.6 아래로 내려가면 선반을 여러 줄로 나누고, 책 순서는 그대로다", () => {
  const layout = shareLayout(shelfOf(60));
  assert.ok(layout.rows.length >= 2);
  assert.ok(layout.scale >= C.minScale - 0.01, `배율 ${layout.scale}`);
  assert.deepEqual(
    layout.rows.flatMap((row) => row.books.map((spot) => spot.key)),
    shelfOf(60).map((item) => item.id),
  );
  for (const row of layout.rows) {
    assert.ok(row.books.length > 0);
    assert.ok(rightEdge(row) <= C.side + INNER);
  }
  // 줄마다 위 여백과 선이 더해져 그림이 세로로 길어진다
  const last = layout.rows[layout.rows.length - 1];
  assert.equal(layout.height, last.lineY + C.line + C.foot);
  assert.ok(layout.rows[1].lineY > layout.rows[0].lineY + C.top);
});

test("책 표시는 내 책장과 같다: 다 읽은 책은 책등 사진(없으면 대표색), 읽을 책은 무채색 판, 읽는 중은 모래색 판", () => {
  const kinds = shareLayout(shelfOf(4)).rows[0].books.map((spot) => spot.kind);
  assert.deepEqual(kinds, ["photo", "plate", "reading", "color"]);
});

test("빈 책장도 선반 한 줄이 그려진다", () => {
  const layout = shareLayout([]);
  assert.equal(layout.rows.length, 1);
  assert.equal(layout.rows[0].books.length, 0);
  assert.equal(layout.height, C.top + C.line + C.foot);
});

test("여러 장으로 나누면 줄마다 한 줄짜리 그림 한 장이 되고, 줄 나누기·배율은 한 장일 때와 같다", () => {
  const items = shelfOf(60);
  const one = shareLayout(items);
  const pages = sharePages(items);
  assert.equal(pages.length, one.rows.length);
  pages.forEach((page, index) => {
    assert.equal(page.rows.length, 1);
    assert.equal(page.width, 1080);
    assert.equal(page.scale, one.scale);
    assert.deepEqual(page.page, { number: index + 1, total: pages.length });
    // 같은 줄의 책이 같은 크기와 가로 자리로 선다(세로 자리만 그 장의 선반에 맞춘다)
    const [row] = page.rows;
    assert.deepEqual(
      row.books.map((spot) => [spot.key, spot.x, spot.width, spot.height, spot.kind]),
      one.rows[index].books.map((spot) => [spot.key, spot.x, spot.width, spot.height, spot.kind]),
    );
    row.books.forEach((spot) => assert.equal(spot.y + spot.height, row.lineY));
  });
  // 장마다 그림 크기가 같다: 모든 줄에서 가장 높은 책을 기준으로 위 여백 95px
  const tallest = Math.max(...one.rows.flatMap((row) => row.books.map((spot) => spot.height)));
  for (const page of pages) {
    assert.equal(page.rows[0].lineY, C.top + tallest);
    assert.equal(page.height, C.top + tallest + C.line + C.foot);
  }
});

test("한 줄에 다 서는 책장은 나눠도 한 장이고 쪽 표시가 없다", () => {
  const pages = sharePages(shelfOf(19));
  assert.equal(pages.length, 1);
  assert.equal(pages[0].page, null);
  assert.deepEqual(pages[0].rows, shareLayout(shelfOf(19)).rows);
  assert.equal(pages[0].height, shareLayout(shelfOf(19)).height);
});

test("파일 이름은 '책등_OO의책장.png'이고 파일 이름에 쓸 수 없는 글자는 뺀다", () => {
  assert.equal(shareFileName("명진"), "책등_명진의책장.png");
  assert.equal(shareFileName("느린 책/갈피?"), "책등_느린책갈피의책장.png");
  assert.equal(shareFileName(""), "책등_나의책장.png");
  // 여러 장으로 나눴으면 장 번호가 붙는다
  assert.equal(shareFileName("명진", 1), "책등_명진의책장_1.png");
  assert.equal(shareFileName("명진", 2), "책등_명진의책장_2.png");
});
