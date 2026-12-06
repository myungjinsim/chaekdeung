import { useEffect, useState } from "react";
import theme from "../styles/theme.js";

const S = theme.shelf;
// 화면 높이에 맞춘 책등 배율(px/mm). 선반 선이 항상 화면 아래쪽에 보이도록,
// 가장 큰 책등이 화면 높이의 58%를 넘지 않게 줄입니다.
const scaleFor = (height, ratio) => Math.max(Math.min(S.pxPerMm, (height * ratio) / S.maxMm), 1.1);

export function useViewportHeight() {
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return height;
}
// ratio: 가장 큰 책등이 화면 높이에서 차지할 수 있는 몫(책장은 0.58, 책 한 권만 보는 화면은 조금 작게).
export default function useShelfScale(ratio = S.heightRatio) {
  return scaleFor(useViewportHeight(), ratio);
}
