import React, { useEffect, useMemo, useState } from "react";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import { Actions, Button, Drawer, ErrorText, Muted, Stack, Tab, Tabs } from "./ui";
import { renderShareCards, saveShareCard, shareFileName, shareLayout, sharePages } from "../utils/shareCard";

// 책장 인증하기 창(오른쪽에서 나옵니다). 내 책장을 그림으로 그려 미리 보여 주고, PNG로 저장합니다.
// 책이 많아 선반이 여러 줄이 되는 책장은 "한 장에 여러 줄"과 "여러 장으로 나누기" 가운데 고를 수 있습니다.
// 여러 장으로 나눴을 때는 그림마다 저장 버튼을 둡니다: 브라우저는 한 번 눌러 여러 파일을 받으려 하면
// 둘째 파일부터 허락을 묻거나 막기 때문입니다(Chrome에서 첫 장만 받아지는 것을 확인했습니다).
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
const MODES = [
  [false, "한 장에 여러 줄"],
  [true, "여러 장으로 나누기"],
];
const ratioOf = (layout) => `${layout.width} / ${layout.height}`;

export default function ShareShelfDrawer({ shelf, ownerName, onCopyAddress, onClose }) {
  // split: 한 줄씩 여러 장으로 나눌지. 선반이 한 줄뿐인 책장에서는 고를 것이 없어 탭을 보이지 않습니다.
  const [split, setSplit] = useState(false);
  // drawn: 그려진 그림({ split, cards: [{ blob, url, page }] }). 그리지 못했으면 cards가 null
  const [drawn, setDrawn] = useState(null);
  const single = useMemo(() => shareLayout(shelf), [shelf]);
  const many = single.rows.length > 1;
  // 그리는 동안에도 그림과 같은 비율의 자리를 잡아 둡니다.
  const frames = useMemo(() => (split ? sharePages(shelf) : [single]), [shelf, single, split]);

  useEffect(() => {
    let alive = true;
    let urls = [];
    renderShareCards(shelf, ownerName, split)
      .then((cards) => {
        if (!alive) return;
        urls = cards.map((card) => URL.createObjectURL(card.blob));
        setDrawn({ split, cards: cards.map((card, index) => ({ ...card, url: urls[index] })) });
      })
      .catch(() => alive && setDrawn({ split, cards: null }));
    return () => {
      alive = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [shelf, ownerName, split]);

  // 지금 고른 방식으로 그려진 그림(방식을 바꾼 직후에는 아직 없습니다)
  const ready = drawn?.split === split ? drawn : null;
  const cards = ready?.cards ?? null;

  // 여러 장으로 나눈 상태(그림이 두 장 이상)
  const paged = split && frames.length > 1;
  const save = (card) => {
    try {
      saveShareCard(card.blob, shareFileName(ownerName, card.page));
      toast.success(card.page ? `${card.page}장을 저장했습니다.` : "책장 그림을 저장했습니다.");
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
          {paged ? (
            <Muted>그림마다 따로 저장합니다</Muted>
          ) : (
            <Button type="button" $primary disabled={!cards} onClick={() => save(cards[0])}>
              이미지 저장
            </Button>
          )}
        </>
      }
    >
      {many && (
        <Tabs role="group" aria-label="그림을 만드는 방식" style={{ marginBottom: 18 }}>
          {MODES.map(([value, text]) => (
            <Tab key={text} type="button" aria-pressed={split === value} onClick={() => setSplit(value)}>
              {text}
            </Tab>
          ))}
        </Tabs>
      )}
      {ready && !cards ? (
        <ErrorText role="alert">그림을 만들지 못했습니다. 창을 닫았다가 다시 열어 주세요.</ErrorText>
      ) : (
        <Stack $gap={16}>
          {frames.map((frame, index) => (
            <Stack key={index} $gap={10}>
              {cards?.[index] ? (
                <Preview
                  src={cards[index].url}
                  alt={`${ownerName}의 책장을 그린 그림${paged ? ` ${index + 1}/${frames.length}` : ""}`}
                  style={{ aspectRatio: ratioOf(frame) }}
                />
              ) : (
                <Waiting role="status" style={{ aspectRatio: ratioOf(frame) }}>
                  그림을 그리는 중입니다
                </Waiting>
              )}
              {paged && (
                <Actions style={{ justifyContent: "flex-end" }}>
                  <Button type="button" $primary disabled={!cards?.[index]} onClick={() => save(cards[index])}>
                    {index + 1}장 저장
                  </Button>
                </Actions>
              )}
            </Stack>
          ))}
        </Stack>
      )}
      <Muted as="p" style={{ marginTop: 16 }}>
        저장한 그림을 스레드나 인스타그램에 올려 보세요.
      </Muted>
    </Drawer>
  );
}
