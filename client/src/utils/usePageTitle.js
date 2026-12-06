import { useEffect } from "react";

// 화면마다 브라우저 탭의 제목을 바꿉니다: "OO의 책장 · 책등", "책 제목 · 책등".
// 이름을 아직 모르면(받는 중이거나 첫 화면) 사이트의 기본 제목으로 둡니다. 기본 제목은 index.html의 것과 같습니다.
export const SITE_NAME = "책등";
export const DEFAULT_TITLE = "책등 · 책장으로 남기는 독서 기록";
export const pageTitle = (name) => (name ? `${name} · ${SITE_NAME}` : DEFAULT_TITLE);

export default function usePageTitle(name) {
  useEffect(() => {
    document.title = pageTitle(name);
  }, [name]);
}
