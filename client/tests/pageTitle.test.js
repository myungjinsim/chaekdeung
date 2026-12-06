import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_TITLE, pageTitle } from "../src/utils/usePageTitle.js";

test("화면 제목은 '이름 · 책등'이고, 이름을 모르면 사이트의 기본 제목이다", () => {
  assert.equal(pageTitle("명진의 책장"), "명진의 책장 · 책등");
  assert.equal(pageTitle("내 책장"), "내 책장 · 책등");
  assert.equal(pageTitle(""), DEFAULT_TITLE);
  assert.equal(pageTitle(undefined), DEFAULT_TITLE);
});

test("기본 제목은 index.html의 제목과 같다", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], DEFAULT_TITLE);
});
