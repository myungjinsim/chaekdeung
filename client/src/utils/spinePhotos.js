import { useSyncExternalStore } from "react";

// "실제 책등 사진 보기" 설정. 보는 사람의 브라우저에만 기억하고(로그인과 무관), 모든 책장에 함께 적용합니다.
//   켜짐(기본): 다 읽은 책은 실제 책등 사진으로.
//   꺼짐: 다 읽은 책도 대표색 + 제목의 만든 책등으로(책장 전체가 글자로 통일).
const KEY = "chaekdeung:spine-photos";
const listeners = new Set();

function read() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function setSpinePhotos(on) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* 저장할 수 없는 환경에서는 이번 화면에서만 적용됩니다. */
  }
  current = on;
  for (const listener of listeners) listener();
}
let current = read();
function subscribe(listener) {
  listeners.add(listener);
  // 다른 탭에서 바꾼 설정도 따라갑니다.
  const onStorage = (event) => {
    if (event.key === KEY) {
      current = read();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
export function useSpinePhotos() {
  return useSyncExternalStore(subscribe, () => current, () => true);
}
