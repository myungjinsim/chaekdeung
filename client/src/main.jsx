import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// UI 글자(고딕): Noto Sans KR. 외부 폰트 CDN 대신 패키지에 든 파일을 우리 주소에서 직접 내보냅니다.
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/500.css'
import '@fontsource/noto-sans-kr/700.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
