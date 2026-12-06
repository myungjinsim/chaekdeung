import { useCallback, useEffect, useRef, useState } from "react";
import theme from "../../styles/theme";
import { hasModifier, isTypingTarget, neighborKey } from "../../utils/arrowStep";

// 책을 "뽑아 보는" 움직임의 상태와 규칙을 모은 훅입니다.
//   - 책등에 마우스를 올려 잠깐 머물면 그 책이 뽑힙니다(스치기만 하면 뽑지 않음).
//   - 책들이 움직이는 동안에는 마우스 아래로 다른 책이 들어와도 반응하지 않고,
//     마우스가 실제로 몇 px 이상 움직였을 때만 다른 책으로 넘어갑니다.
//   - 표지는 마우스가 닿는 순간부터 미리 받아, 펼칠 때 빈 칸이 먼저 열리지 않게 합니다.
//   - 휴대폰·키보드에서는 누르면 뽑고, 다시 누르면 넣습니다.
//   - 책이 하나 뽑혀 있는 동안에는(마우스로 뽑았든 초점으로 뽑았든) 좌우 화살표로 옆 책을 뽑습니다.
//     초점도 그 책등으로 옮기고, 마우스가 실제로 움직이기 전까지는 키보드로 고른 책을 그대로 둡니다.
//   - enabled가 false인 동안(책을 집어 순서를 바꾸는 중)에는 올려두기·누르기에 반응하지 않습니다.
const M = theme.motion;
const MOVE_THRESHOLD = 4; // 마우스가 이만큼(px) 움직여야 다른 책으로 넘어갑니다
const keyAt = (target) => target?.closest?.("[data-slot]")?.dataset.slot ?? null;

// 표지 그림 미리 받기: 받아서 그릴 준비(decode)까지 끝내 둡니다.
const coverCache = new Map(); // 주소 → Promise
const decoded = new Set(); // 그릴 준비가 끝난 표지의 주소
function preloadCover(url, priority = "auto") {
  if (!url) return Promise.resolve();
  if (!coverCache.has(url)) {
    const image = new Image();
    image.fetchPriority = priority;
    image.decoding = "async";
    image.src = url;
    coverCache.set(
      url,
      (image.decode ? image.decode() : new Promise((resolve) => (image.onload = resolve)))
        .catch(() => undefined)
        .then(() => decoded.add(url)),
    );
  }
  return coverCache.get(url);
}
export const coverIsReady = (url) => decoded.has(url);

export default function usePullOut({ coverOf, openMs, railRef, enabled = true }) {
  const [openKey, setOpenKey] = useState(null);
  // 방금 넣은 책(들어가는 움직임이 끝날 때까지 펼친 면을 남겨 둡니다)
  const [closingKey, setClosingKey] = useState(null);
  const [moving, setMoving] = useState(false);
  const [, redraw] = useState(0);
  const shown = useRef(null); // 지금 뽑혀 있거나 뽑으려는 책
  const hoverTimer = useRef(null);
  const closeTimer = useRef(null);
  const motionTimer = useRef(null);
  const pending = useRef(null);
  const lockUntil = useRef(0);
  const pointer = useRef({ x: 0, y: 0, atOpenX: 0, atOpenY: 0, type: "mouse" });

  // 표지를 미리 받습니다. 다 받았을 때 그 책이 화면에 펼쳐져 있으면 그 책만 다시 그립니다.
  const warm = useCallback(
    (key, priority) => {
      const url = coverOf(key);
      if (!url || decoded.has(url)) return;
      preloadCover(url, priority).then(() => {
        if (shown.current === key) redraw((count) => count + 1);
      });
    },
    [coverOf],
  );
  // 잠깐 동안 마우스 판정을 멈춥니다(책들이 움직이거나 선반이 옆으로 밀리는 동안).
  const lock = useCallback((ms) => {
    lockUntil.current = performance.now() + ms;
  }, []);

  // 책등을 누르고 있는 동안에는(꾹 눌러 집을지 기다리는 중) 올려두기로 뽑히지 않게 합니다.
  const hold = useCallback(
    (ms) => {
      clearTimeout(hoverTimer.current);
      pending.current = null;
      lock(ms);
    },
    [lock],
  );

  const open = useCallback(
    (key) => {
      clearTimeout(hoverTimer.current);
      clearTimeout(closeTimer.current);
      pending.current = null;
      pointer.current.atOpenX = pointer.current.x;
      pointer.current.atOpenY = pointer.current.y;
      lock(openMs + 40);
      shown.current = key;
      if (key !== null) warm(key);
      setOpenKey((previous) => {
        if (previous !== key) {
          setClosingKey(previous);
          setMoving(true);
          clearTimeout(motionTimer.current);
          motionTimer.current = setTimeout(() => {
            setMoving(false);
            setClosingKey(null);
          }, openMs + 60);
        }
        return key;
      });
    },
    [lock, openMs, warm],
  );
  useEffect(
    () => () => {
      clearTimeout(hoverTimer.current);
      clearTimeout(closeTimer.current);
      clearTimeout(motionTimer.current);
    },
    [],
  );

  // 마우스가 어느 책 위에 있는지 보고, 잠깐 머물면 그 책을 뽑습니다.
  const consider = useCallback(
    (key) => {
      if (!key || key === openKey) {
        clearTimeout(hoverTimer.current);
        pending.current = null;
        return;
      }
      if (pending.current === key) return;
      const { x, y, atOpenX, atOpenY } = pointer.current;
      if (openKey !== null && Math.hypot(x - atOpenX, y - atOpenY) < MOVE_THRESHOLD) return;
      clearTimeout(hoverTimer.current);
      pending.current = key;
      warm(key);
      hoverTimer.current = setTimeout(() => open(key), M.hoverDelay);
    },
    [open, openKey, warm],
  );
  // 움직임이 끝나면, 그 사이 마우스가 옮겨 갔을 때만 지금 위치로 한 번 다시 판정합니다.
  useEffect(() => {
    if (moving) return;
    const { x, y, atOpenX, atOpenY, type } = pointer.current;
    if (type !== "mouse" || Math.hypot(x - atOpenX, y - atOpenY) < MOVE_THRESHOLD) return;
    const element = document.elementFromPoint(x, y);
    if (element && railRef.current?.contains(element)) consider(keyAt(element));
  }, [moving]); // eslint-disable-line react-hooks/exhaustive-deps

  // 책이 뽑혀 있는 동안의 좌우 화살표: 초점이 어디에 있든(마우스로 뽑아 초점이 책등에 없어도) 옆 책을 뽑습니다.
  // 글을 쓰는 칸에 초점이 있거나, 책을 집어 순서를 바꾸는 중(enabled=false)에는 듣지 않습니다. 맨 끝에서는 멈춥니다.
  useEffect(() => {
    if (openKey === null || !enabled) return undefined;
    const onKey = (event) => {
      if ((event.key !== "ArrowRight" && event.key !== "ArrowLeft") || hasModifier(event) || isTypingTarget(event.target)) return;
      const spines = [...(railRef.current?.querySelectorAll("[data-spine]") ?? [])];
      const keys = spines.map(keyAt);
      if (!keys.includes(openKey)) return;
      event.preventDefault();
      const next = neighborKey(keys, openKey, event.key);
      if (next === null) return;
      // 키보드로 옮겼다고 적어 두면, 마우스가 원래 책 위에 그대로 있어도 다시 그 책으로 돌아가지 않습니다
      // (마우스가 실제로 몇 px 움직였을 때만 올려두기 판정을 다시 합니다).
      pointer.current.type = "keyboard";
      clearTimeout(closeTimer.current);
      open(next);
      spines[keys.indexOf(next)].focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openKey, enabled, open, railRef]);

  const railProps = {
    onPointerDown: (event) => {
      pointer.current.type = event.pointerType;
    },
    onPointerMove: (event) => {
      pointer.current.type = event.pointerType;
      if (!enabled || event.pointerType !== "mouse") return;
      pointer.current.x = event.clientX;
      pointer.current.y = event.clientY;
      clearTimeout(closeTimer.current);
      if (performance.now() < lockUntil.current) return;
      consider(keyAt(event.target));
    },
    // 책을 놓으면(마우스가 선반을 떠나면) 제자리로 들어갑니다.
    onPointerLeave: (event) => {
      if (event.pointerType !== "mouse") return;
      clearTimeout(hoverTimer.current);
      pending.current = null;
      closeTimer.current = setTimeout(() => open(null), 160);
    },
    onKeyDown: (event) => {
      pointer.current.type = "keyboard";
      if (event.key === "Escape") open(null);
      // 좌우 화살표로 책등 사이를 옮겨 다닙니다(초점이 간 책이 뽑힙니다).
      // 책이 이미 뽑혀 있을 때의 화살표는 위의 document 쪽이 맡으므로, 여기서는 뽑힌 책이 없을 때만 초점을 옮깁니다.
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (shown.current !== null || !event.target.matches("[data-spine]")) return;
      const spines = [...event.currentTarget.querySelectorAll("[data-spine]")];
      const next = spines[spines.indexOf(event.target) + (event.key === "ArrowRight" ? 1 : -1)];
      if (next) {
        event.preventDefault();
        next.focus();
      }
    },
  };
  // 책등을 눌렀을 때: 마우스는 뽑기만, 터치·키보드는 뽑기/넣기를 번갈아.
  const press = (key) => {
    if (!enabled) return;
    if (pointer.current.type === "mouse") open(key);
    else open(openKey === key ? null : key);
  };
  const focus = (event, key) => {
    if (enabled && event.target.matches(":focus-visible") && openKey !== key) open(key);
  };

  // show: 정한 책을 바로 뽑습니다(휴대폰 창의 "이전 책 / 다음 책").
  return { openKey, closingKey, moving, railRef, railProps, press, focus, show: open, close: () => open(null), lock, hold, warm };
}
