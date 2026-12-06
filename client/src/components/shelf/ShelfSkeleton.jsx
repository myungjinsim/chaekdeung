import React, { useEffect, useState } from "react";
import styled from "@emotion/styled";
import theme from "../../styles/theme";
import useShelfScale from "../../utils/useShelfScale";
import { Baseline, Fill, Head, mobile } from "../ui";

// 책장을 받는 동안의 자리 표시입니다. "가져오는 중" 글자 대신 선반 선 위에 무채색 책등 모양을 세워 둡니다.
// 한참 기다려도 오지 않으면(잠들어 있던 서버가 깨어나는 중) 선반 아래 안내 줄에 한 줄로 알립니다.
const { shelf: S, motion: M } = theme;
// 책등 하나의 [폭(px), 높이(mm)]. 무작위를 쓰지 않아 늘 같은 모양으로 서 있습니다.
const SPINES = [
  [34, 218], [26, 196], [44, 225], [30, 188], [22, 210], [38, 200], [28, 222], [48, 194],
  [24, 205], [36, 215], [30, 190], [42, 225], [26, 208], [32, 198], [22, 220], [40, 192],
  [28, 212], [34, 202], [24, 224], [46, 196], [30, 206], [26, 216], [38, 190], [32, 221],
];

const Row = styled.div`
  display: flex;
  align-items: flex-end;
  gap: ${S.gap}px;
  padding: 0 var(--side);
  overflow: hidden;
  i {
    display: block;
    flex: none;
    background: var(--plate);
    box-shadow: inset 0 0 0 1px var(--plate-line);
    animation: shelf-wait ${M.wait}ms ease-in-out infinite;
  }
  @keyframes shelf-wait {
    50% {
      opacity: 0.5;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    i {
      animation: none;
    }
  }
`;

// 아직 모르는 제목 자리(책장 이름): 글자 높이만 한 무채색 띠
const TitleGhost = styled.span`
  display: inline-block;
  width: min(7em, 60vw);
  height: 0.82em;
  background: var(--plate);
  vertical-align: baseline;
`;

// 휴대폰 폭에서는 안내 줄이 좁아, 깨우는 중이라는 안내가 뜨면 오른쪽 글은 잠시 숨깁니다.
const WideOnly = styled.span`
  ${mobile} {
    display: none;
  }
`;

// waiting이 ms 넘게 이어지면 true가 됩니다.
function useSlow(waiting, ms = M.wakeNotice) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(timer);
  }, [waiting, ms]);
  return slow;
}
const WAKING = "서버를 깨우는 중입니다. 처음 접속은 1분 가까이 걸릴 수 있습니다";

export default function ShelfSkeleton({ label = "책장을 가져오는 중", right = null }) {
  const scale = useShelfScale();
  const slow = useSlow(true);
  const ratio = scale / S.pxPerMm;
  return (
    <>
      {/* 화면 낭독기에는 글로 알립니다. */}
      <p className="sr-only" role="status">
        {slow ? `${label}. ${WAKING}` : label}
      </p>
      <Row aria-hidden="true" data-skeleton="shelf">
        {SPINES.map(([width, heightMm], index) => (
          <i
            key={index}
            style={{
              width: Math.round(width * ratio),
              height: Math.round(heightMm * scale),
              animationDelay: `${index * 70}ms`,
            }}
          />
        ))}
      </Row>
      <Baseline left={slow ? WAKING : ""} right={slow && right ? <WideOnly>{right}</WideOnly> : right} />
    </>
  );
}

// 화면 머리(작은 라벨과 책장 이름)까지 갖춘 대기 모양. title을 모르면 무채색 띠로 자리를 잡아 둡니다.
// 책장이 도착해도 머리와 선반의 자리가 그대로라 화면이 흔들리지 않습니다.
export function ShelfWaiting({ headLabel, title = null, label, right = null }) {
  return (
    <>
      <Head label={headLabel} title={title ?? <TitleGhost aria-hidden="true" />} />
      <Fill style={{ minHeight: 24 }} />
      <ShelfSkeleton label={label} right={right} />
    </>
  );
}
