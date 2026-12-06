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
// 작은 선반(팔로우한 책장, 책장 찾기 결과)의 높이와 배율. 한 화면에 책장 두 줄이 들어오도록 화면 높이에서 정합니다.
export function useSmallShelfSize() {
  const viewport = useViewportHeight();
  const height = Math.min(Math.max(Math.floor((viewport - 438) / 2), 150), Math.round(S.maxMm * S.pxPerMm * S.smallScale) + 8);
  return { height, scale: (height - 8) / S.maxMm };
}
// 휴대폰에서는 책등이 화면 높이의 절반쯤만 차지하고, 화면이 낮으면 머리·안내·아래 탭의 자리(mobileReserve)를 먼저 남깁니다.
const phoneScale = (height) => Math.max(Math.min(S.pxPerMm, Math.min(height * S.heightRatioMobile, height - S.mobileReserve) / S.maxMm), 1.1);
const isPhone = () => window.innerWidth <= theme.layout.mobile;
// ratio: 가장 큰 책등이 화면 높이에서 차지할 수 있는 몫(책장은 0.58, 책 한 권만 보는 화면은 조금 작게).
export default function useShelfScale(ratio = S.heightRatio) {
  const height = useViewportHeight();
  return ratio === S.heightRatio && isPhone() ? phoneScale(height) : scaleFor(height, ratio);
}
