import { test } from "node:test";
import assert from "node:assert/strict";
import { dropIndex, moveKey, packedCenters, sameOrder } from "../src/utils/reorder.js";

test("책을 다른 자리로 옮기면 나머지 책의 순서는 그대로다", () => {
  assert.deepEqual(moveKey(["a", "b", "c", "d"], "a", 2), ["b", "c", "a", "d"]);
  assert.deepEqual(moveKey(["a", "b", "c", "d"], "d", 0), ["d", "a", "b", "c"]);
  assert.deepEqual(moveKey(["a", "b", "c"], "b", 1), ["a", "b", "c"]);
});

test("자리 번호가 범위를 벗어나면 맨 앞이나 맨 끝에 놓고, 없는 책이면 아무것도 바꾸지 않는다", () => {
  assert.deepEqual(moveKey(["a", "b", "c"], "a", 99), ["b", "c", "a"]);
  assert.deepEqual(moveKey(["a", "b", "c"], "c", -5), ["c", "a", "b"]);
  const keys = ["a", "b"];
  assert.equal(moveKey(keys, "x", 0), keys);
});

test("나머지 책들을 붙였을 때의 가운데 좌표를 구한다", () => {
  const widths = { a: 40, b: 60, c: 20 };
  assert.deepEqual(packedCenters(["a", "b", "c"], (key) => widths[key], { start: 48, gap: 4 }), [68, 122, 166]);
});

test("집은 책의 가운데가 지난 책의 수가 들어갈 자리다", () => {
  const centers = [68, 122, 166];
  assert.equal(dropIndex(centers, 10), 0);
  assert.equal(dropIndex(centers, 68), 0);
  assert.equal(dropIndex(centers, 100), 1);
  assert.equal(dropIndex(centers, 130), 2);
  assert.equal(dropIndex(centers, 999), 3);
  assert.equal(dropIndex([], 50), 0);
});

test("순서가 같은지 비교한다", () => {
  assert.equal(sameOrder(["a", "b"], ["a", "b"]), true);
  assert.equal(sameOrder(["a", "b"], ["b", "a"]), false);
  assert.equal(sameOrder(["a"], ["a", "b"]), false);
});
