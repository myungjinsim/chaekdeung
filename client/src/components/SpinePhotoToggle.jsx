import React from "react";
import styled from "@emotion/styled";
import { setSpinePhotos, useSpinePhotos } from "../utils/spinePhotos";

// 책장 제목 줄 오른쪽에 두는 작은 스위치: 다 읽은 책을 실제 책등 사진으로 볼지, 색과 제목으로 볼지.
const Switch = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
  border: 0;
  background: none;
  font-size: 12.5px;
  color: var(--muted);
  white-space: nowrap;
  i {
    position: relative;
    width: 26px;
    height: 14px;
    border: 1.5px solid currentColor;
    border-radius: 999px;
    transition: background 180ms ease;
  }
  i::after {
    content: "";
    position: absolute;
    top: 1.5px;
    left: 1.5px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: currentColor;
    transition: transform 180ms ease;
  }
  &[aria-checked="true"] {
    color: var(--ink);
  }
  &[aria-checked="true"] i::after {
    transform: translateX(12px);
  }
  @media (prefers-reduced-motion: reduce) {
    i,
    i::after {
      transition: none;
    }
  }
`;

export default function SpinePhotoToggle() {
  const on = useSpinePhotos();
  return (
    <Switch type="button" role="switch" aria-checked={on} onClick={() => setSpinePhotos(!on)}>
      <i aria-hidden="true" />
      실제 책등 사진
    </Switch>
  );
}
