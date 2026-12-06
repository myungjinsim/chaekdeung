import { useEffect, useState } from "react";
import theme from "../styles/theme.js";

// 화면 조건(폭, 움직임 줄이기 등)이 맞는지 알려 주고, 바뀌면 다시 그리게 합니다.
export default function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
export const PHONE_QUERY = `(max-width: ${theme.layout.mobile}px)`;
// 휴대폰 화면(폭 640px 이하)인지. 이때만 휴대폰용 배치(위로 올려 다음 책장, 아래 탭, 아래에서 올라오는 창)를 씁니다.
export const usePhone = () => useMedia(PHONE_QUERY);
