import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 공유 미리보기 그림은 절대 주소여야 해서, 배포 주소를 빌드할 때 index.html에 넣습니다.
  // VITE_SITE_URL이 없으면 Vercel이 알려 주는 운영 주소를 쓰고, 그것도 없으면(로컬) 상대 주소로 둡니다.
  const env = loadEnv(mode, process.cwd(), '')
  const site = env.VITE_SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  const siteUrl = site.trim().replace(/\/+$/, '')
  return {
    plugins: [
      react(),
      { name: 'chaekdeung-site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl) },
    ],
  }
})
