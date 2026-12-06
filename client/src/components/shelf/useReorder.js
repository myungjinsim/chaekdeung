import { useCallback, useEffect, useRef, useState } from "react";
import theme from "../../styles/theme";
import { dropIndex, moveKey, packedCenters, sameOrder } from "../../utils/reorder";

// 책을 꾹 눌러 순서를 바꾸는 움직임의 상태와 규칙을 모은 훅입니다. 외부 라이브러리 없이 pointer 이벤트로 만듭니다.
//   - 책등을 꾹 누르면(약 0.35초) 그 책이 집힙니다. 그 전에 8px 넘게 움직이면 취소하고 평소처럼 동작합니다.
//   - 집힌 책은 손가락·마우스를 따라 좌우로 움직이고, 나머지 책은 자리를 내줍니다.
//   - 놓으면 그 자리에 꽂히고(onReorder), Esc를 누르거나 선반 밖에서 놓으면 원래 자리로 돌아갑니다.
//   - 선반 끝 근처로 끌면 선반이 가로로 저절로 넘어갑니다.
//   - 키보드: 스페이스로 집기, 좌우 화살표로 옮기기, 스페이스/엔터로 놓기, Esc로 취소.
//
// 집힌 책의 가로 위치는 줄(ul)의 CSS 변수 --drag-x로만 바꿉니다. 그래서 끄는 동안 React가 다시 그리는 것은
// "들어갈 자리"가 바뀔 때뿐입니다.
const { shelf: S, motion: M } = theme;
const OUTSIDE = 60; // 선반 위아래로 이만큼(px) 벗어나서 놓으면 취소
const keyAt = (target) => target?.closest?.("[data-spine]")?.closest("[data-slot]")?.dataset.slot ?? null;

export default function useReorder({ enabled, keys, widthOf, titleOf, start, railRef, rowRef, onReorder, onGrab, onRelease }) {
  // 집은 책: { key, mode: "pointer" | "keyboard", index(들어갈 자리) }
  const [drag, setDrag] = useState(null);
  // 화면에 보여 줄 순서. 끄는 동안의 미리 보기이고, 놓은 뒤에는 바깥의 목록이 바뀔 때까지 유지합니다.
  const [order, setOrder] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const press = useRef(null); // 꾹 누르기를 기다리는 중: { key, pointerId, x, y, type, timer }
  const live = useRef(null); // 끄는 동안 프레임마다 쓰는 값
  const frame = useRef(0);
  const suppressClickUntil = useRef(0);
  const pointerType = useRef("mouse");
  const latest = useRef({});
  latest.current = { keys, widthOf, titleOf, start, onReorder, onGrab, onRelease, drag, order };

  // 바깥의 목록이 바뀌면(저장 반영, 실패해서 되돌림, 책이 늘거나 줄어듦) 미리 보기를 버립니다.
  const signature = keys.join(",");
  useEffect(() => {
    setOrder(null);
    if (live.current || latest.current.drag) cancel();
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  const finish = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const state = live.current;
    live.current = null;
    if (state) {
      try {
        railRef.current?.releasePointerCapture(state.pointerId);
      } catch {
        /* 이미 놓인 포인터 */
      }
    }
    setDrag(null);
    latest.current.onRelease?.();
  }, [railRef]);
  const cancel = useCallback(
    (message) => {
      clearPress();
      setOrder(null);
      if (message) setAnnouncement(message);
      finish();
    },
    [finish],
  );
  // 놓기: 미리 보던 순서를 그대로 확정합니다.
  const commit = useCallback(() => {
    const { keys: base, drag: current, titleOf: title, onReorder: save } = latest.current;
    if (!current) return;
    // 끄는 중이면 방금 잰 자리(화면에 아직 반영되지 않았을 수 있음)를 씁니다.
    const index = live.current ? live.current.index : current.index;
    const next = moveKey(base, current.key, index);
    if (sameOrder(next, base)) setOrder(null);
    else {
      setOrder(next);
      save(next);
    }
    setAnnouncement(`‘${title(current.key)}’을(를) ${index + 1}번째에 꽂았습니다.`);
    finish();
  }, [finish]);

  // 끄는 동안 프레임마다: 집힌 책을 포인터에 맞추고, 들어갈 자리를 다시 재고, 끝 근처면 선반을 넘깁니다.
  const tick = useCallback(() => {
    const state = live.current;
    const rail = railRef.current;
    const row = rowRef.current;
    if (!state || !rail || !row) return;
    const railBox = rail.getBoundingClientRect();
    const fromLeft = state.x - railBox.left;
    const fromRight = railBox.right - state.x;
    if (fromLeft < S.edge) rail.scrollLeft -= Math.ceil(((S.edge - Math.max(fromLeft, 0)) / S.edge) * S.edgeSpeed);
    else if (fromRight < S.edge) rail.scrollLeft += Math.ceil(((S.edge - Math.max(fromRight, 0)) / S.edge) * S.edgeSpeed);
    const x = Math.min(Math.max(state.x - railBox.left + rail.scrollLeft - state.grab, state.start - 20), state.max);
    row.style.setProperty("--drag-x", `${x}px`);
    const index = dropIndex(state.centers, x + state.width / 2);
    if (index !== state.index) {
      state.index = index;
      setDrag({ key: state.key, mode: "pointer", index });
      setOrder(moveKey(latest.current.keys, state.key, index));
    }
    frame.current = requestAnimationFrame(tick);
  }, [railRef, rowRef]);

  // 꾹 누르기가 끝나 책을 집습니다.
  const grab = useCallback(() => {
    const pending = press.current;
    press.current = null;
    const rail = railRef.current;
    const row = rowRef.current;
    const slot = pending && row?.querySelector(`[data-slot="${CSS.escape(pending.key)}"]`);
    if (!pending || !rail || !slot) return;
    const { keys: base, widthOf: width, start: left } = latest.current;
    const others = base.filter((key) => key !== pending.key);
    const slotLeft = slot.getBoundingClientRect().left - row.getBoundingClientRect().left;
    live.current = {
      key: pending.key,
      pointerId: pending.pointerId,
      x: pending.x,
      y: pending.y,
      start: left,
      max: row.scrollWidth - width(pending.key) - left + 20,
      width: width(pending.key),
      grab: pending.x - rail.getBoundingClientRect().left + rail.scrollLeft - slotLeft,
      centers: packedCenters(others, width, { start: left, gap: S.gap }),
      index: base.indexOf(pending.key),
    };
    row.style.setProperty("--drag-x", `${slotLeft}px`);
    try {
      rail.setPointerCapture(pending.pointerId);
    } catch {
      /* 포인터가 이미 사라진 경우 */
    }
    latest.current.onGrab?.();
    setDrag({ key: pending.key, mode: "pointer", index: live.current.index });
    setOrder(base);
    setAnnouncement(`‘${latest.current.titleOf(pending.key)}’을(를) 집었습니다. 옮길 자리에서 놓으세요.`);
    frame.current = requestAnimationFrame(tick);
  }, [railRef, rowRef, tick]);

  // 끄는 동안에는 손가락을 움직여도 화면이 넘어가지 않게 하고(터치), Esc로 취소할 수 있게 합니다.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;
    const blockScroll = (event) => {
      if (live.current) event.preventDefault();
    };
    const onKey = (event) => {
      if (event.key === "Escape" && live.current) cancel("순서 바꾸기를 그만두었습니다.");
    };
    rail.addEventListener("touchmove", blockScroll, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      rail.removeEventListener("touchmove", blockScroll);
      window.removeEventListener("keydown", onKey);
      clearPress();
      cancelAnimationFrame(frame.current);
    };
  }, [railRef, cancel]);
  // 집었던 책이 제자리를 찾아 들어간 뒤에 변수를 지웁니다(먼저 지우면 들어가는 움직임이 사라집니다).
  useEffect(() => {
    if (drag) return undefined;
    const timer = setTimeout(() => rowRef.current?.style.removeProperty("--drag-x"), M.shift + 60);
    return () => clearTimeout(timer);
  }, [drag, rowRef]);

  const handlers = {
    onPointerDown: (event) => {
      pointerType.current = event.pointerType;
      if (!enabled || drag || (event.pointerType === "mouse" && event.button !== 0)) return;
      const key = keyAt(event.target);
      if (!key) return;
      clearPress();
      press.current = {
        key,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        type: event.pointerType,
        timer: setTimeout(grab, S.pressMs),
      };
    },
    onPointerMove: (event) => {
      const pending = press.current;
      if (pending && event.pointerId === pending.pointerId) {
        // 꾹 누르기 전에 움직였으면 평소 동작(가로로 넘기기, 다른 책 보기)입니다.
        if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > S.pressSlop) clearPress();
        return;
      }
      const state = live.current;
      if (state && event.pointerId === state.pointerId) {
        state.x = event.clientX;
        state.y = event.clientY;
      }
    },
    onPointerUp: (event) => {
      clearPress();
      const state = live.current;
      if (!state || event.pointerId !== state.pointerId) return;
      suppressClickUntil.current = performance.now() + 400;
      const box = railRef.current.getBoundingClientRect();
      const inside = event.clientY > box.top - OUTSIDE && event.clientY < box.bottom + OUTSIDE;
      if (inside) commit();
      else cancel("선반 밖에서 놓아 원래 자리로 돌아갔습니다.");
    },
    onPointerCancel: (event) => {
      clearPress();
      if (live.current && event.pointerId === live.current.pointerId) cancel("순서 바꾸기를 그만두었습니다.");
    },
    // 책을 옮긴 직후의 누름은 '뽑아 보기'로 치지 않습니다.
    onClickCapture: (event) => {
      if (performance.now() < suppressClickUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    // 터치로 꾹 누를 때 이미지 저장·글자 선택 메뉴가 뜨지 않게 합니다(마우스 오른쪽 버튼 메뉴는 그대로 둡니다).
    onContextMenu: (event) => {
      if (enabled && (pointerType.current !== "mouse" || live.current) && keyAt(event.target)) event.preventDefault();
    },
    // 키보드로 집은 채 다른 곳으로 초점이 가면 그만둡니다.
    onBlurCapture: (event) => {
      if (drag?.mode === "keyboard" && !event.currentTarget.contains(event.relatedTarget)) cancel("순서 바꾸기를 그만두었습니다.");
    },
    onKeyDownCapture: (event) => {
      if (!enabled || live.current) return;
      const key = keyAt(event.target);
      if (!key || !event.target.matches("[data-spine]")) return;
      const stop = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      // 키를 누르고 있어 반복되는 입력으로는 집거나 놓지 않습니다.
      if (event.repeat && (event.key === " " || event.key === "Enter")) {
        stop();
        return;
      }
      if (drag?.mode !== "keyboard") {
        if (event.key !== " ") return;
        stop();
        suppressClickUntil.current = performance.now() + 400;
        const index = keys.indexOf(key);
        onGrab?.();
        setDrag({ key, mode: "keyboard", index });
        setOrder(keys);
        setAnnouncement(`‘${titleOf(key)}’을(를) 집었습니다. 지금 ${index + 1}번째입니다. 좌우 화살표로 옮기고 스페이스로 놓습니다.`);
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        stop();
        const index = Math.min(Math.max(drag.index + (event.key === "ArrowRight" ? 1 : -1), 0), keys.length - 1);
        if (index === drag.index) return;
        setDrag({ ...drag, index });
        setOrder(moveKey(keys, drag.key, index));
        setAnnouncement(`${index + 1}번째로 옮김. 전체 ${keys.length}권.`);
      } else if (event.key === " " || event.key === "Enter") {
        stop();
        suppressClickUntil.current = performance.now() + 400;
        commit();
      } else if (event.key === "Escape") {
        stop();
        cancel("순서 바꾸기를 그만두었습니다. 원래 자리로 돌아갔습니다.");
      } else if (event.key === "Tab") {
        cancel("순서 바꾸기를 그만두었습니다.");
      }
    },
    // 스페이스를 뗄 때 버튼이 눌린 것으로 처리되지 않게 합니다.
    onKeyUpCapture: (event) => {
      if (enabled && event.key === " " && performance.now() < suppressClickUntil.current) event.preventDefault();
    },
  };

  return { drag, order, announcement, handlers, cancel };
}
