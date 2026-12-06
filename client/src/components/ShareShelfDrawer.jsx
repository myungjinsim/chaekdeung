import React, { useEffect, useMemo, useState } from "react";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import { Button, Drawer, ErrorText, Muted } from "./ui";
import { renderShareCard, saveShareCard, shareFileName, shareLayout } from "../utils/shareCard";

// 책장 인증하기 창(오른쪽에서 나옵니다). 내 책장을 그림 한 장으로 그려 미리 보여 주고, PNG로 저장합니다.
const Preview = styled.img`
  display: block;
  width: 100%;
  height: auto;
  box-shadow: 0 0 0 1px var(--hairline);
`;
const Waiting = styled.p`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  background: var(--plate);
  box-shadow: 0 0 0 1px var(--hairline);
  color: var(--muted);
`;

export default function ShareShelfDrawer({ shelf, ownerName, onCopyAddress, onClose }) {
  // card: 그려진 그림({ blob, url }). 아직이면 null, 그리지 못했으면 false
  const [card, setCard] = useState(null);
  // 그리는 동안에도 그림과 같은 비율의 자리를 잡아 둡니다.
  const ratio = useMemo(() => {
    const layout = shareLayout(shelf);
    return `${layout.width} / ${layout.height}`;
  }, [shelf]);

  useEffect(() => {
    let alive = true;
    let url = null;
    renderShareCard(shelf, ownerName)
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setCard({ blob, url });
      })
      .catch(() => alive && setCard(false));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [shelf, ownerName]);

  const save = () => {
    try {
      saveShareCard(card.blob, shareFileName(ownerName));
      toast.success("책장 그림을 저장했습니다.");
    } catch {
      toast.error("저장하지 못했습니다. 그림을 길게 눌러 직접 저장해 주세요.");
    }
  };

  return (
    <Drawer
      label="내 책장"
      title="책장 인증하기"
      onClose={onClose}
      footer={
        <>
          <Button type="button" onClick={onCopyAddress}>
            주소 복사
          </Button>
          <Button type="button" $primary disabled={!card} onClick={save}>
            이미지 저장
          </Button>
        </>
      }
    >
      {card ? (
        <Preview src={card.url} alt={`${ownerName}의 책장을 그린 그림`} style={{ aspectRatio: ratio }} />
      ) : card === false ? (
        <ErrorText role="alert">그림을 만들지 못했습니다. 창을 닫았다가 다시 열어 주세요.</ErrorText>
      ) : (
        <Waiting role="status" style={{ aspectRatio: ratio }}>
          그림을 그리는 중입니다
        </Waiting>
      )}
      <Muted as="p" style={{ marginTop: 16 }}>
        저장한 그림을 스레드나 인스타그램에 올려 보세요.
      </Muted>
    </Drawer>
  );
}
