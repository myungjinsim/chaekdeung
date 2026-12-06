import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "@emotion/styled";
import { toast } from "react-toastify";
import { useAuth } from "../contexts/AuthContext";
import { messageOf, userAPI } from "../services/api";
import { PlainHeader } from "../components/Header";
import { Baseline, Button, Ghosts, Label, Screen, Title, mobile } from "../components/ui";
import useShelfScale from "../utils/useShelfScale";
import { saveStep } from "../utils/onboarding";
import theme from "../styles/theme";
import usePageTitle from "../utils/usePageTitle";

// 책장 만들기 1/3: 가입 직후 책장에 붙일 이름을 정합니다. 제목 자리가 곧 입력 칸입니다.
const NameInput = styled.input`
  min-width: 1.2em;
  padding: 0 0 12px;
  border: 0;
  border-bottom: 2px solid var(--ink);
  background: transparent;
  font: inherit;
  letter-spacing: inherit;
  color: var(--ink);
  caret-color: var(--accent);
  &:focus {
    outline: none;
  }
  &::placeholder {
    color: var(--muted);
    opacity: 0.5;
  }
`;
const Stage = styled.div`
  position: relative;
  flex: 1;
  padding: 82px var(--side) 0;
  ${mobile} {
    padding-top: 32px;
  }
`;
const GhostSpot = styled.div`
  position: absolute;
  right: 20%;
  bottom: 0;
  ${mobile} {
    display: none;
  }
`;
// 한글은 한 글자가 1em, 그 밖의 글자는 그보다 좁습니다.
const widthOf = (text) => [...text].reduce((sum, char) => sum + (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(char) ? 1 : 0.6), 0);

export default function WelcomePage() {
  usePageTitle("책장 만들기");
  const { user, checkAuthStatus } = useAuth();
  const navigate = useNavigate();
  const scale = useShelfScale();
  const [name, setName] = useState(user.name ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (name.trim() !== user.name) {
        await userAPI.updateProfile({ name: name.trim() });
        await checkAuthStatus();
      }
      saveStep(user, "books");
      navigate("/my", { replace: true });
    } catch (error) {
      toast.error(messageOf(error));
      setSaving(false);
    }
  };

  return (
    <>
      <PlainHeader right="1 / 3" />
      <Screen as="form" onSubmit={submit}>
        <Stage>
          <Label style={{ marginBottom: 22 }}>책장 만들기 — 이름 정하기</Label>
          <Title as="div" style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline" }}>
            <label className="sr-only" htmlFor="shelf-name">
              책장에 붙일 이름
            </label>
            <NameInput
              id="shelf-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              autoFocus
              autoComplete="nickname"
              placeholder="이름"
              style={{ width: `${Math.max(widthOf(name), 1.2) + 0.1}em` }}
            />
            <span style={{ color: "var(--muted)", opacity: 0.5, paddingLeft: "0.12em" }}>의 책장</span>
          </Title>
          <p style={{ margin: "26px 0 24px", fontSize: theme.size.text, lineHeight: 1.75 }}>
            책장에 붙일 이름을 적어 주세요.
            <br />
            다른 사람에게는 이 이름과 책장만 보입니다.
          </p>
          <Button type="submit" $primary disabled={saving || !name.trim()}>
            {saving ? "만드는 중..." : "책장 만들기 →"}
          </Button>
          <GhostSpot>
            <Ghosts height={Math.round(theme.shelf.maxMm * scale)} />
          </GhostSpot>
        </Stage>
        <Baseline left="가입이 끝났습니다. 이름만 정하면 책장이 생깁니다" right="여기에 책이 꽂힙니다 ↗" />
      </Screen>
    </>
  );
}
