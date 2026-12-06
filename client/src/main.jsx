import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// UI 글자(고딕): Noto Sans KR. 외부 폰트 CDN 대신 패키지에 든 파일을 우리 주소에서 직접 내보냅니다.
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/500.css'
import '@fontsource/noto-sans-kr/700.css'
import App from './App.jsx'
import { wakeServer } from './services/api'

// 화면 코드를 그리기 전에 서버부터 깨웁니다(잠들어 있었다면 그만큼 먼저 깨어납니다).
wakeServer()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
