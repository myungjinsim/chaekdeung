// 뽑혀 있는 책에서 좌우 화살표로 옆 책을 고르는 규칙입니다(화면 없이 시험할 수 있게 계산만 떼어 둡니다).

// keys: 선반에 꽂힌 순서대로의 책 열쇠, current: 지금 뽑혀 있는 책, key: 누른 키.
// 옆 책의 열쇠를 돌려주고, 맨 끝이거나 화살표가 아니면 null입니다.
export function neighborKey(keys, current, key) {
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  const index = keys.indexOf(current);
  if (!step || index < 0) return null;
  return keys[index + step] ?? null;
}

// 글을 쓰는 칸(입력 칸, 글 상자, 고르는 칸, 편집할 수 있는 영역)에 초점이 있는지.
// 그런 곳에서의 화살표는 커서를 옮기는 키이므로 책을 옮기는 데 쓰지 않습니다.
export function isTypingTarget(target) {
  if (!target || typeof target.tagName !== "string") return false;
  return Boolean(target.isContentEditable) || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName.toUpperCase());
}

// 보조 키(Shift·Ctrl·Alt·Meta)와 함께 누른 화살표는 브라우저나 낭독기의 단축키일 수 있어 건드리지 않습니다.
export const hasModifier = (event) => Boolean(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);
