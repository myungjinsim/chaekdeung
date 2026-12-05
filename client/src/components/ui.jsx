import styled from "@emotion/styled";

// 여러 화면이 함께 쓰는 작은 모양들입니다. 카드·그림자 없이 선과 글자로만 구성합니다.
export const Page = styled.main`
  padding: 0 var(--gutter) 96px;
  max-width: 1480px;
  margin: 0 auto;
`;
export const Narrow = styled.main`
  padding: 0 var(--gutter) 96px;
  max-width: 460px;
  margin: 0 auto;
`;
export const Eyebrow = styled.p`
  font-size: 12.5px;
  letter-spacing: 0.08em;
  color: var(--muted);
`;
export const Display = styled.h1`
  font-family: var(--serif);
  font-weight: 400;
  font-size: clamp(34px, 6.4vw, 84px);
  line-height: 1.08;
  letter-spacing: -0.03em;
`;
export const SectionTitle = styled.h2`
  font-family: var(--serif);
  font-weight: 400;
  font-size: clamp(22px, 3vw, 32px);
  line-height: 1.2;
  letter-spacing: -0.02em;
`;
export const Notice = styled.p`
  padding: 40px var(--gutter);
  color: var(--muted);
`;
export const ErrorText = styled.p`
  color: var(--warn);
  font-size: 13.5px;
`;
export const Button = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 8px 16px;
  border: 1.5px solid var(--ink);
  border-radius: 0;
  background: ${(props) => (props.$solid ? "var(--ink)" : "transparent")};
  color: ${(props) => (props.$solid ? "var(--paper)" : "var(--ink)")};
  font-weight: 700;
  font-size: 14px;
  text-decoration: none;
  white-space: nowrap;
  &:hover:not(:disabled) {
    background: ${(props) => (props.$solid ? "transparent" : "var(--ink)")};
    color: ${(props) => (props.$solid ? "var(--ink)" : "var(--paper)")};
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;
export const TextButton = styled.button`
  padding: 0;
  border: 0;
  background: none;
  text-decoration: underline;
  text-underline-offset: 3px;
  font-size: inherit;
  color: ${(props) => (props.$muted ? "var(--muted)" : "var(--ink)")};
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;
export const Field = styled.label`
  display: grid;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
`;
export const Input = styled.input`
  width: 100%;
  min-height: 44px;
  padding: 8px 0;
  border: 0;
  border-bottom: 1.5px solid var(--ink);
  border-radius: 0;
  background: transparent;
  font-size: 16px;
  font-weight: 400;
  &::placeholder {
    color: #a09d96;
  }
  &:focus {
    outline: none;
    border-bottom-width: 3px;
  }
`;
export const Textarea = styled.textarea`
  width: 100%;
  min-height: 132px;
  padding: 12px;
  border: 1.5px solid var(--ink);
  border-radius: 0;
  background: #fff;
  font-size: 15px;
  line-height: 1.7;
  resize: vertical;
  &:focus {
    outline: none;
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
`;
// 밑줄로 고르는 탭(필터)
export const Tabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
`;
export const Tab = styled.button`
  padding: 4px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  font-size: 14px;
  color: var(--muted);
  &[aria-pressed="true"] {
    color: var(--ink);
    font-weight: 700;
    border-bottom-color: var(--ink);
  }
  span {
    margin-left: 4px;
    font-variant-numeric: tabular-nums;
  }
`;
