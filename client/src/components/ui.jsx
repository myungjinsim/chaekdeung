import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import styled from "@emotion/styled";
import theme from "../styles/theme";

// 모든 화면이 함께 쓰는 부품입니다. 값은 styles/theme.js에서만 가져옵니다.
const { size, layout, motion } = theme;
export const mobile = `@media (max-width: ${layout.mobile}px)`;
// $로 시작하는 속성은 모양을 정하는 데만 쓰고 화면(DOM)이나 다른 컴포넌트로 넘기지 않습니다.
// ("as"는 태그를 바꾸는 데 쓰이도록 넘기지 않습니다.)
const styleOnly = { shouldForwardProp: (prop) => prop !== "as" && !prop.startsWith("$") };

// ── 화면 틀 ──────────────────────────────────────────────────────────────────
// 한 화면은 위쪽 메뉴 아래를 꽉 채우고, 맨 아래에 선반 선(Baseline)이 놓입니다.
export const Screen = styled.main`
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - ${layout.header}px - var(--tabbar));
  min-height: calc(100dvh - ${layout.header}px - var(--tabbar));
  /* 휴대폰에서 아래 탭이 있는 화면은, 선반 선이 첫 화면(안내 줄 아래에 "위로 올리면 다음 책장"이 있음)과 같은 높이에 오게 그만큼 띄웁니다. */
  ${mobile} {
    padding-bottom: var(--shelf-foot);
  }
`;
// 좌우 여백이 있는 구역
export const Pad = styled.div`
  padding: 0 var(--side);
`;
// 남는 높이를 차지해 아래쪽 내용을 선반 선까지 밀어 내립니다.
export const Fill = styled.div`
  flex: 1;
`;
export const Stack = styled("div", styleOnly)`
  display: grid;
  gap: ${(props) => props.$gap ?? 12}px;
`;
export const Actions = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  /* 휴대폰에서는 작은 네모 버튼이 한 줄에 들어오게 간격과 안쪽 여백을 줄입니다. */
  ${mobile} {
    gap: 8px;
    > button,
    > a {
      padding-left: 12px;
      padding-right: 12px;
    }
  }
`;

// ── 글자 ─────────────────────────────────────────────────────────────────────
// 작은 라벨(제목 위, 구역 이름)
export const Label = styled.p`
  font-size: ${size.label}px;
  font-weight: 400; /* 구역 제목(h2)으로 쓸 때도 같은 굵기 */
  line-height: 1.2;
  letter-spacing: 0.09em;
  color: var(--muted);
`;
export const Title = styled.h1`
  font-family: var(--font-title);
  font-weight: 400;
  font-size: ${size.title}px;
  line-height: 1;
  letter-spacing: -0.025em;
  ${mobile} {
    font-size: ${size.titleMobile}px;
    line-height: 1.15;
  }
`;
// 뽑은 책 제목, 옆 창 제목, 화면 안의 두 번째 제목
export const Heading = styled.h2`
  font-family: var(--font-title);
  font-weight: 400;
  font-size: ${size.heading}px;
  line-height: 1.2;
  letter-spacing: -0.02em;
  ${mobile} {
    font-size: 26px;
  }
`;
export const Muted = styled("span", styleOnly)`
  font-size: ${(props) => (props.$small ? size.label : size.small)}px;
  color: var(--muted);
`;
export const ErrorText = styled.p`
  font-size: ${size.small}px;
  font-weight: 500;
`;
export const Notice = styled.p`
  padding: 30px var(--side);
  font-size: ${size.small}px;
  color: var(--muted);
`;
// 인용(책장 주인의 한마디, 추천 메모, 감상평): 왼쪽 선 하나와 바탕체
export const Quote = styled.blockquote`
  padding-left: 14px;
  border-left: 2px solid var(--ink);
  font-family: var(--font-title);
  font-size: ${size.quote}px;
  line-height: 1.65;
  white-space: pre-wrap;
`;

// ── 화면 머리 ────────────────────────────────────────────────────────────────
// 왼쪽에 작은 라벨·제목·(탭), 오른쪽 위에 통계, 그 아래에 버튼 줄.
const HeadWrap = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px 32px;
  padding: 30px var(--side) 0;
  ${mobile} {
    flex-direction: column;
    gap: 0;
    padding-top: 16px;
  }
`;
// 휴대폰에서는 이름 → 통계 한 줄 → 탭 → 버튼 순서로 세웁니다.
const HeadMain = styled.div`
  min-width: 0;
  ${mobile} {
    display: contents;
  }
`;
const HeadSide = styled.div`
  display: grid;
  justify-items: end;
  gap: 25px;
  ${mobile} {
    display: contents;
  }
`;
const HeadPart = styled.div`
  ${mobile} {
    order: ${(props) => props.$order};
    margin-top: ${(props) => props.$gap ?? 0}px;
    /* 휴대폰용 한 줄(brief)이 있으면 큰 숫자 통계는 숨깁니다. */
    &[data-wide-only="true"] {
      display: none;
    }
  }
`;
// 휴대폰에서 통계 대신 보여 주는 한 줄("꽂은 책 19 · 다 읽음 11"). 넓은 화면에서는 보이지 않습니다.
const HeadBrief = styled.p`
  display: none;
  ${mobile} {
    display: block;
    order: 1;
    margin-top: 6px;
    font-size: ${size.label}px;
    line-height: 1.5;
    color: var(--muted);
    a:hover {
      color: var(--ink);
    }
    [data-accent="true"] {
      color: var(--accent);
    }
  }
`;
// brief를 주면 휴대폰에서는 통계(stats) 자리에 그 한 줄만 보입니다.
export function Head({ label, title, stats = null, brief = null, actions = null, children = null }) {
  return (
    <HeadWrap>
      <HeadMain>
        {label && <Label style={{ marginBottom: 8 }}>{label}</Label>}
        <Title>{title}</Title>
        {brief && <HeadBrief>{brief}</HeadBrief>}
        {children && <HeadPart $order={2}>{children}</HeadPart>}
      </HeadMain>
      {(stats || actions) && (
        <HeadSide>
          {stats && (
            <HeadPart $order={1} $gap={12} data-wide-only={brief ? "true" : undefined}>
              {stats}
            </HeadPart>
          )}
          {actions && (
            <HeadPart $order={3} $gap={16}>
              <Actions>{actions}</Actions>
            </HeadPart>
          )}
        </HeadSide>
      )}
    </HeadWrap>
  );
}
// 통계: 큰 숫자와 그 아래 작은 라벨. 휴대폰에서는 한 줄로 줄입니다.
const StatRow = styled.dl`
  display: flex;
  ${mobile} {
    gap: 14px;
  }
`;
const StatItem = styled.div`
  width: 84px;
  dd {
    font-family: var(--font-title);
    font-size: ${size.stat}px;
    line-height: 1;
    padding-top: 3px;
  }
  dt {
    margin-top: 7px;
    font-size: ${size.label}px;
    line-height: 1.2;
    color: var(--muted);
  }
  &[data-accent="true"] dd {
    color: var(--accent);
  }
  /* 누르면 다른 화면으로 가는 항목(문장 N) */
  &[data-link="true"] dt a:hover {
    color: var(--ink);
  }
  ${mobile} {
    width: auto;
    display: flex;
    align-items: baseline;
    gap: 5px;
    dd {
      font-size: 20px;
      padding: 0;
    }
    dt {
      margin: 0;
    }
  }
`;
// items: [값, 라벨, 강조 여부, 누르면 갈 주소(선택)]
export function Stats({ items }) {
  return (
    <StatRow>
      {items.map(([value, label, accent, to]) => (
        <StatItem key={label} data-accent={Boolean(accent)} data-link={Boolean(to)}>
          <dd>{to ? <Link to={to}>{value}</Link> : value}</dd>
          <dt>{to ? <Link to={to}>{label} →</Link> : label}</dt>
        </StatItem>
      ))}
    </StatRow>
  );
}

// ── 버튼·탭 ──────────────────────────────────────────────────────────────────
// 각진 네모 버튼. 기본은 선만 있는 버튼, $primary는 검정 주 버튼(한 줄에 하나만).
export const Button = styled("button", styleOnly)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: ${(props) => (props.$block ? 11 : 9)}px 16px;
  border: 1px solid var(--ink);
  background: ${(props) => (props.$primary ? "var(--ink)" : "transparent")};
  color: ${(props) => (props.$primary ? "var(--bg)" : "var(--ink)")};
  font-size: ${size.small}px;
  font-weight: 500;
  line-height: 1.25;
  white-space: nowrap;
  width: ${(props) => (props.$block ? "100%" : "auto")};
  transition: opacity 120ms ease;
  &:hover:not(:disabled) {
    opacity: 0.78;
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;
// 글자만 있는 버튼(자세히, 책장에서 빼기, 닫기, 팔로우 취소)
export const TextButton = styled("button", styleOnly)`
  padding: 0;
  border: 0;
  background: none;
  font-size: ${size.small}px;
  color: ${(props) => (props.$ink ? "var(--ink)" : "var(--muted)")};
  white-space: nowrap;
  &:hover:not(:disabled) {
    color: var(--ink);
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;
// 탭·필터·읽기 상태: 글자만. 고른 것은 검정 글자에 밑줄.
export const Tabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px 26px;
`;
export const Tab = styled.button`
  padding: 0 0 3px;
  border: 0;
  border-bottom: 1px solid transparent;
  background: none;
  font-size: ${size.small}px;
  line-height: 1.3;
  color: var(--muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  &[aria-pressed="true"],
  &[aria-current="page"] {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  &:hover:not(:disabled) {
    color: var(--ink);
  }
  &:disabled {
    cursor: progress;
  }
`;

// ── 입력 ─────────────────────────────────────────────────────────────────────
export const Field = styled.label`
  display: grid;
  gap: 2px;
  font-size: ${size.label}px;
  color: var(--muted);
`;
// 한 줄 입력은 밑줄 한 줄. 바탕은 칠하지 않습니다.
export const Input = styled("input", styleOnly)`
  width: 100%;
  padding: 6px 0 12px;
  border: 0;
  border-bottom: 1px solid var(--ink);
  background: transparent;
  font-size: ${(props) => (props.$large ? 18 : size.body)}px;
  color: var(--ink);
  caret-color: var(--accent);
  &::placeholder {
    color: var(--muted);
    opacity: 0.7;
  }
  &:focus {
    outline: none;
    box-shadow: 0 1px 0 var(--ink);
  }
`;
// 긴 글 입력만 선으로 두른 상자
export const Textarea = styled.textarea`
  display: block;
  width: 100%;
  min-height: 170px;
  padding: 14px 16px;
  border: 1px solid var(--ink);
  background: transparent;
  font-size: ${size.body}px;
  line-height: 1.65;
  caret-color: var(--accent);
  resize: vertical;
  &::placeholder {
    color: var(--muted);
    opacity: 0.7;
  }
  &:focus {
    outline: 1px solid var(--ink);
    outline-offset: 0;
  }
`;

// ── 목록 ─────────────────────────────────────────────────────────────────────
// 가는 줄로 나뉜 목록(감상평, 제보, 관리 목록)
export const Rows = styled.ul``;
export const Row = styled.li`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 0;
  border-bottom: 1px solid var(--hairline);
`;
export const RowMain = styled.div`
  flex: 1;
  min-width: 0;
  strong {
    display: block;
    font-size: ${size.body}px;
    font-weight: 700;
    line-height: 1.45;
  }
  span {
    font-size: ${size.label}px;
    color: var(--muted);
  }
`;

// ── 선반 선 ──────────────────────────────────────────────────────────────────
// 화면 끝에서 끝까지 가는 선반 선과, 그 아래의 작은 안내 한 줄.
const Line = styled.div`
  border-top: ${layout.line}px solid var(--ink);
`;
const StripRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: ${layout.strip}px;
  padding: 0 var(--side);
  font-size: ${size.label}px;
  color: var(--muted);
  a:hover,
  button:hover {
    color: var(--ink);
  }
`;
// 선반 선 아래의 안내 한 줄(왼쪽 안내, 오른쪽 개수·다음 갈 곳)
export function Strip({ left = null, right = null, ...rest }) {
  return (
    <StripRow {...rest}>
      <span>{left}</span>
      <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{right}</span>
    </StripRow>
  );
}
export function Baseline({ left = null, right = null }) {
  return (
    <Line>
      <Strip left={left} right={right} />
    </Line>
  );
}
// 아직 책이 없는 자리: 점선으로 그린 책등 몇 개
const GhostRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 7px;
  i {
    display: block;
    border: 1px dashed var(--muted);
    border-bottom: 0;
    opacity: 0.75;
  }
`;
const GHOSTS = [
  [52, 0.9],
  [40, 0.82],
  [76, 0.96],
  [46, 0.87],
];
export function Ghosts({ height = 500 }) {
  return (
    <GhostRow aria-hidden="true">
      {GHOSTS.map(([width, ratio]) => (
        <i key={width} style={{ width: Math.round((width * height) / 500), height: Math.round(height * ratio) }} />
      ))}
    </GhostRow>
  );
}

// ── 옆 창 ────────────────────────────────────────────────────────────────────
const Veil = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  background: var(--veil);
  animation: veil-in 200ms ease;
  @keyframes veil-in {
    from {
      opacity: 0;
    }
  }
`;
const Panel = styled.aside`
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 51;
  display: flex;
  flex-direction: column;
  width: min(${layout.drawer}px, 100%);
  padding: 92px var(--side) 0 40px;
  background: var(--drawer);
  animation: drawer-in 320ms ${motion.ease};
  @keyframes drawer-in {
    from {
      transform: translate3d(100%, 0, 0);
    }
  }
  ${mobile} {
    padding: 28px var(--side) 0;
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;
const PanelHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
`;
const PanelBody = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 24px;
`;
const PanelFoot = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 0 118px;
  border-top: 1px solid var(--hairline);
  font-size: ${size.small}px;
  ${mobile} {
    padding-bottom: 24px;
  }
`;
// 오른쪽에서 나오는 창(책 꽂기, 책 추천하고 가기). Esc나 바깥을 누르면 닫힙니다.
export function Drawer({ label, title, onClose, footer = null, children }) {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);
  return (
    <>
      <Veil onClick={onClose} />
      <Panel role="dialog" aria-modal="true" aria-label={title}>
        <PanelHead>
          <div>
            {label && <Label style={{ marginBottom: 8 }}>{label}</Label>}
            <Heading>{title}</Heading>
          </div>
          <TextButton type="button" onClick={onClose} style={{ marginTop: 6 }}>
            닫기
          </TextButton>
        </PanelHead>
        <PanelBody>{children}</PanelBody>
        {footer && <PanelFoot>{footer}</PanelFoot>}
      </Panel>
    </>
  );
}
