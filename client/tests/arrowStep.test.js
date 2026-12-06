import assert from "node:assert/strict";
import { test } from "node:test";
import { hasModifier, isTypingTarget, neighborKey } from "../src/utils/arrowStep.js";

const keys = ["a", "b", "c"];

test("뽑힌 책에서 좌우 화살표를 누르면 옆 책으로 넘어간다", () => {
  assert.equal(neighborKey(keys, "a", "ArrowRight"), "b");
  assert.equal(neighborKey(keys, "b", "ArrowRight"), "c");
  assert.equal(neighborKey(keys, "c", "ArrowLeft"), "b");
});

test("선반의 맨 끝에서는 멈춘다(반대쪽 끝으로 넘어가지 않는다)", () => {
  assert.equal(neighborKey(keys, "c", "ArrowRight"), null);
  assert.equal(neighborKey(keys, "a", "ArrowLeft"), null);
  assert.equal(neighborKey(["only"], "only", "ArrowRight"), null);
});

test("화살표가 아닌 키나 선반에 없는 책이면 아무 책도 고르지 않는다", () => {
  assert.equal(neighborKey(keys, "b", "Enter"), null);
  assert.equal(neighborKey(keys, "b", "ArrowUp"), null);
  assert.equal(neighborKey(keys, "없는 책", "ArrowRight"), null);
  assert.equal(neighborKey([], null, "ArrowRight"), null);
});

test("글을 쓰는 칸에 초점이 있으면 책을 옮기는 키로 쓰지 않는다", () => {
  for (const tagName of ["INPUT", "TEXTAREA", "SELECT", "input"]) assert.equal(isTypingTarget({ tagName }), true);
  assert.equal(isTypingTarget({ tagName: "DIV", isContentEditable: true }), true);
  for (const tagName of ["BUTTON", "A", "BODY", "LI"]) assert.equal(isTypingTarget({ tagName }), false);
  assert.equal(isTypingTarget(null), false);
  assert.equal(isTypingTarget({}), false);
});

test("보조 키와 함께 누른 화살표는 건드리지 않는다", () => {
  assert.equal(hasModifier({ altKey: true }), true);
  assert.equal(hasModifier({ shiftKey: true }), true);
  assert.equal(hasModifier({ metaKey: true }), true);
  assert.equal(hasModifier({ ctrlKey: true }), true);
  assert.equal(hasModifier({}), false);
});
