# 책등

서점 서가를 거닐다 책등에 끌려 책을 뽑아 보는 경험을 온라인으로 옮긴 서비스입니다.
다른 사람의 책장을 책등으로 구경하다가 "나도 읽어 봐야겠다" 싶은 책을 뽑아 보고, 내 책장에 꽂습니다.
내 책장에서는 안 읽은 책이 무채색 판에 제목만 적힌 채 꽂혀 있다가(읽는 중인 책은 연한 모래색 판), 다 읽으면 실제 책등 사진이 아래에서부터 차오릅니다.

아주대학교 "실전웹사이트개발" 기말 프로젝트입니다.

| | 주소 |
| --- | --- |
| 서비스 (화면, Vercel) | https://chaekdeung-one.vercel.app |
| API 서버 (Render) | https://chaekdeung-api.onrender.com |
| 화면(클라이언트) 코드 | [`client/`](https://github.com/myungjinsim/chaekdeung/tree/main/client) |
| 서버 코드 | [`server/`](https://github.com/myungjinsim/chaekdeung/tree/main/server) |

화면과 서버를 한 저장소에 두었습니다. **화면 코드는 `client/`, 서버 코드는 `server/`** 에 있고, DB 스키마와 시드는 `supabase/`에 있습니다.
서버는 무료 요금제라 한동안 요청이 없으면 잠듭니다. 10분마다 깨워 두지만, 잠들어 있었다면 처음 열 때 책장이 뜨기까지 1분 가까이 걸릴 수 있습니다(그동안 화면에는 선반 모양의 자리 표시와 "서버를 깨우는 중입니다" 안내가 보입니다).

![첫 화면: 다른 사람의 책장 하나가 화면을 채웁니다](docs/screenshots/01-home.png)

![남의 책장에서 책을 뽑아 본 모습](docs/screenshots/02-visit-open.png)

![내 책장: 읽을 책은 무채색 판, 읽는 중인 책은 연한 모래색 판, 다 읽은 책은 실제 책등](docs/screenshots/03-my-shelf.png)

![책장 인증하기: 내 책장을 그림 한 장으로 저장합니다](docs/screenshots/13-share-shelf.png)

## 할 수 있는 일

- **책장 구경**: 첫 화면에 다른 회원의 책장 하나가 무작위로 뜹니다. 책등에 마우스를 올리면 책이 살짝 올라오고, 잠깐 머물면 그 자리에서 표지와 정보가 펼쳐집니다. 모든 책장은 공개이고 주소는 `/#/shelf/<회원 ID>`입니다.
- **책장 찾기**: 첫 화면의 `책장 찾기: 닉네임` 칸에 닉네임의 일부를 적으면 그 이름의 책장들이 작은 선반으로 나옵니다(`/#/shelves?q=`). 줄을 누르면 그 책장으로 갑니다.
- **내 책장 만들기**: 가입하면 책장에 붙일 이름을 정하고, 빈 책장에 첫 책을 꽂습니다.
- **내 책장에 꽂기**: 예스24에서 책을 찾아 [읽을 책으로] 또는 [다 읽은 책으로] 꽂습니다. 남의 책장에서 본 책을 꽂으면 어느 책장에서 발견했는지 남습니다.
- **책장 정리**: 내 책장의 책등을 꾹 눌러 좌우로 끌면 순서가 바뀝니다(키보드는 스페이스로 집고 좌우 화살표). 이 순서가 그 책장의 순서라서 남이 볼 때도 주인이 정한 대로 꽂혀 있습니다.
- **휴대폰에서**: 첫 화면은 위로 올리면 다음 책장이 따라 올라오고, 메뉴는 화면 아래의 글자 탭으로, 책은 누르면 아래에서 올라오는 창으로 봅니다(폭 640px 이하. 넓은 화면은 그대로).
- **책장 인증하기**: 내 책장을 그림 한 장(PNG)으로 저장해 스레드나 인스타그램에 올릴 수 있습니다. 책등은 내 책장의 순서와 표시 그대로 그려지고, 브라우저에서 바로 만들어 서버를 거치지 않습니다. 책이 많은 책장은 한 장에 여러 줄로 담거나 한 줄씩 여러 장으로 나눌 수 있습니다.
- **독서 기록**: 읽을 책 / 읽는 중 / 다 읽음. 다 읽으면 책등이 차오릅니다. 책 상세에서 감상평을 쓰고, 다른 사람의 감상평에 좋아요를 누릅니다.
- **문장 모으기**: 내 책장에 꽂은 책에서 옮겨 적고 싶은 문장을 여러 개 남깁니다(쪽수는 선택). 문장은 책 상세에 모여 누구나 읽고, 다른 사람의 문장에 좋아요를 누릅니다.
- **인기 TOP**: 가장 많이 꽂힌 책, 좋아요 많은 감상평.
- **팔로우**: 마음에 드는 책장을 팔로우하고 한 화면에 모아 봅니다.
- **책 추천**: 남의 책장에 책을 메모(추천 이유)와 함께 추천합니다. 추천한 책은 선반 끝에 눕혀 쌓이고, 책장 주인이 눌러서 메모를 읽고 꽂을지 돌려보낼지 정합니다.
- **책등 사진 제보**: 예스24에 책등 사진이 없는 책은 회원이 직접 찍어 올리고, 관리자가 승인하면 모든 책장에 그 사진으로 보입니다.
- **관리자**: 책등 제보 승인·반려, 감상평·추천 메모·책 정보 관리, 회원 역할 변경과 계정 정지.
- **검색·공유 노출**: 첫 주소에 제목·설명·대표 주소·공유 미리보기 그림(`og.png`)·사이트 정보(JSON-LD)를 두고 `robots.txt`·`sitemap.xml`을 함께 올렸습니다. 화면마다 브라우저 탭의 제목이 바뀝니다. 화면 주소가 `#` 뒤에 있어 책장·책 화면이 하나씩 따로 검색에 잡히지는 않습니다.

## 기술 스택

수업 실습(푸드맵, 8주차)과 같은 도구와 구조를 씁니다.

| | |
| --- | --- |
| 화면 | React 19 + Vite (JavaScript), react-router-dom, @tanstack/react-query, axios, react-hook-form, @emotion, @supabase/supabase-js |
| 서버 | Node.js + Express 5 + TypeScript, `routes → controllers → services → models`, @supabase/supabase-js |
| DB·로그인 | Supabase (PostgreSQL, RLS, Auth: 이메일 · Google · 네이버) |
| 테스트 | jest + supertest, PGlite(실제 PostgreSQL에 SQL 실행), node:test |
| 배포 | Vercel(화면) + Render(서버) |

```
client/     화면 (Vercel에 배포)
server/     API 서버 (Render에 배포)
supabase/   schema.sql(표 10개·함수·RLS) · seed.sql(책 258권) · seed-books.json(예스24에서 받아 고정한 책 정보) · bestsellers.json(받아 둔 베스트셀러 목록) · rls-verify.sql(권한 검증)
local/      Docker 없이 로컬에서 Supabase 자리를 대신하는 개발용 묶음
docs/       스펙.md · 구조요약.md · 설계.md · 보안.md · 스크린샷
AGENTS.md   AI 도구에게 주는 작업 지침(CLAUDE.md는 이 파일을 가리킵니다)
```

무엇을 만드는지는 [docs/스펙.md](docs/스펙.md), 구조를 빨리 보려면 [docs/구조요약.md](docs/구조요약.md), 설계 이유는 [docs/설계.md](docs/설계.md), 위험과 막은 방법은 [docs/보안.md](docs/보안.md)에 있습니다.

## 로컬에서 실행하기

Node.js 22 이상이 필요합니다. 터미널 세 개에서 차례로 실행합니다.

```bash
# 1) 로컬 DB 묶음 (포트 54321). 처음 실행하면 PostgREST를 내려받고 server/.env, client/.env.local을 만듭니다.
cd local && npm install && npm start

# 2) API 서버 (포트 3000)
cd server && npm install && npm run dev

# 3) 화면 (포트 5173) → http://localhost:5173
cd client && npm install && npm run dev
```

예시 회원 22명과 책장을 넣으려면(처음 한 번):

```bash
cd server && npm run demo:seed     # 로그인 정보는 server/.env.demo-accounts.local 에 저장됩니다(커밋 제외)
```

예시 데이터는 책장 22개(책장마다 18~19권), 책 258권(책등 사진 있음 248권), 감상평 88편, 좋아요 250개, 팔로우 38건, 대기 중 추천 10건, 대기 중 책등 제보 3건, 모은 문장 3개입니다. 책은 예스24의 종합·분야별 베스트셀러(2026년 12월 6일 기준, 17개 분야)에서 단행본만 골랐고, 책장마다 취향을 살리는 스테디셀러를 두세 권씩 남겼습니다. 감상평은 책 내용을 말하지 않는 개인적인 소감으로만 썼고, 문장 예시는 저작권이 끝난 윤동주의 시구뿐입니다. 책 정보는 `supabase/seed-books.json`에 고정되어 있어 이 명령은 예스24를 부르지 않습니다.

- 로컬 DB는 임베디드 PostgreSQL 17 + 실제 PostgREST + 이메일 로그인 대역(`local/auth.mjs`)입니다. 시작할 때마다 `supabase/schema.sql`과 `seed.sql`을 다시 적용합니다. 데이터를 지우고 새로 시작하려면 `cd local && npm run reset`.
- Docker가 있다면 Supabase CLI(`supabase start`)로 띄우고 `server/.env`, `client/.env.local`에 그 주소와 키를 넣어도 됩니다.
- 로컬에서는 이메일 로그인만 됩니다. Google·네이버 버튼은 실제 Supabase 프로젝트에 연결해야 켜집니다.
- 로컬에는 Supabase Storage가 없어 책등 사진을 `server/.uploads`에 저장합니다(`STORAGE_DRIVER=local`).

## 테스트

```bash
cd server && npm test            # jest 262건 + PGlite SQL 46건
cd server && npm run verify:flow # 띄워 둔 서버에 실제 요청 77건 (예스24 검색 포함)
cd client && npm test            # 화면 계산 38건
cd client && npm run lint
```

2026-12-06에 돌린 결과입니다(로컬: 임베디드 PostgreSQL 17 + PostgREST).

| 무엇 | 결과 |
| --- | --- |
| 서버 (jest + supertest) | 262건 통과, 실패 0 |
| DB (PGlite에 실제 SQL: 제약·RLS·승인 트랜잭션·순서 바꾸기·책장 찾기·문장) | 46건 통과, 실패 0 |
| 화면 계산 (책등 치수, 순서 바꾸기 자리 계산, 화살표로 옆 책 고르기, 책장 그림의 배치와 여러 장으로 나누기, 화면 제목, 로그인 뒤 돌아갈 주소) | 38건 통과, 실패 0 |
| 띄운 서버에 실제 요청 (가입부터 승인·정지까지, 예스24 검색 포함) | 77건 통과, 실패 0 |
| 타입 검사 · lint · build | 오류 없음 |

배포한 뒤에는 같은 흐름 검증을 실제 서버(https://chaekdeung-api.onrender.com, Supabase 서울)를 상대로 돌려 77건이 모두 통과했습니다(2026-12-06 저녁, 문장 모으기까지 포함). 임시 계정 3개로만 쓰고 지웠으며, 끝난 뒤 표 10개의 행 수가 시작 전과 같았습니다. 예스24 검색, 닉네임으로 책장 찾기, 책등 사진을 Storage에 올리고 승인하기, 계정 정지까지 포함합니다.
로그인 화면의 Google·네이버 버튼은 Supabase에 연결된 방식만 켜지고, 연결되지 않은 방식은 꺼진 채 "아직 연결되지 않았습니다"로 보입니다. 이메일 로그인은 항상 됩니다.

| 무엇을 | 어디서 |
| --- | --- |
| 표의 제약, RLS 정책(비회원·회원·관리자), 두 승인 트랜잭션(전체 반영·실패 시 전체 취소) | `server/tests/schema.postgres.ts` |
| 서비스의 입력 검증과 권한 처리(403/404/409) | `server/tests/services.test.ts` |
| 주소별 권한(401/403), 요청 횟수 제한, 업로드 크기 제한 | `server/tests/api.test.ts` |
| 예스24 검색·상세 읽기(실제 페이지 조각), 책등 사진 판별, 고정 주소 | `server/tests/yes24.test.ts` |
| Supabase SQL Editor에서 직접 돌려 보는 권한 검증(26항목) | `supabase/rls-verify.sql` |

## 수업 필수 항목이 구현된 곳

| 실습 | 항목 | 구현 위치 |
| --- | --- | --- |
| 5주차 | 목록 | 내 책장 `client/src/pages/MyShelfPage.jsx`, 책 찾기 `BooksPage.jsx`, 책장 찾기 `ShelfSearchPage.jsx` · `GET /api/shelf`, `GET /api/books`, `GET /api/shelves?q=` |
| | 필터 | 읽을 책·읽는 중·다 읽음(`MyShelfPage.jsx`. 책장 전체를 한 번 받아 화면에서 거릅니다. 서버도 `GET /api/shelf?status=`로 같은 필터를 받습니다), 제목·저자·정렬(`BooksPage.jsx`, `GET /api/books?q=&sort=`) |
| | 상세 | 책 상세 + 감상평 `client/src/pages/BookPage.jsx` · `GET /api/books/:id`, `GET /api/reviews?bookId=` |
| | 좋아요 | 감상평 좋아요 `BookPage.jsx` · `POST/DELETE /api/reviews/:id/like` · `review_likes` 표 |
| | 인기 TOP | `client/src/components/Tops.jsx`, `PopularPage.jsx` · `GET /api/books/popular`, `GET /api/reviews/popular` |
| 6주차 | Express 계층 구조 | `server/src/{routes,controllers,services,models}` (예스24 중계는 `server/src/yes24/`) |
| | 테스트 | `server/tests/*` (jest + supertest + PGlite) |
| | 배포 | `render.yaml`, `client/vercel.json`, 아래 "배포" |
| 7주차 | Supabase 표와 시드 | `supabase/schema.sql`(표 10개), `supabase/seed.sql`(책 258권), `server/scripts/demo-plan.ts` · `seed-demo.ts`(예시 회원 22명) |
| 8주차 | 로그인 세 가지 | 이메일·Google·네이버(OIDC): `client/src/services/auth.js`, `SocialLoginButtons.jsx`, `AuthCallbackHandler.jsx`, `server/src/middleware/auth.middleware.ts`, `server/scripts/setup-naver-oidc.ts` |
| | 권한 세 단계 | `docs/설계.md`의 권한 표 · `auth.middleware.ts`(`isAuthenticated`, `requireAdmin`) · `client/src/components/{ProtectedRoute,AdminRoute}.jsx` |
| | RLS | `supabase/schema.sql` 4절(모든 표, 정책 31개) · 회원 요청을 요청자 토큰으로 보내는 `getUserSupabase` |
| | 제출 → 관리자 승인 트랜잭션 | 책등 사진 제보: `chaekdeung_approve_spine_submission`(schema.sql 3-2절) · `server/src/services/spineSubmissions.service.ts` · 제보 화면 `SpineSubmitPage.jsx` · 관리 화면 `pages/admin/SpineTab.jsx` |
| | (회원 간 승인) | 책 추천 → 주인이 꽂기: `chaekdeung_decide_recommendation` · `recommendations.service.ts` · `client/src/components/shelf/RecommendPile.jsx` |

## 배포

순서: Supabase → Render(서버) → Vercel(화면) → 예시 데이터와 관리자 → (선택) Google·네이버 로그인.

화면과 서버가 한 저장소에 있으므로 **Render와 Vercel 양쪽에서 Root Directory를 꼭 지정해야 합니다**(Render는 `server`, Vercel은 `client`). 지정하지 않으면 저장소 맨 위에서 빌드하려다 실패합니다.

### 1. Supabase

1. 새 프로젝트를 만듭니다.
2. SQL Editor에서 `supabase/schema.sql` 전체를 붙여 넣어 실행하고, 이어서 `supabase/seed.sql`(책 258권)을 실행합니다. 두 파일 모두 여러 번 실행해도 됩니다.
3. `supabase/rls-verify.sql`을 실행해 26항목의 `pass` 열이 모두 `true`인지 확인합니다(검사 데이터는 남지 않습니다).
4. Authentication → Sign In / Providers → Email에서 **Confirm email을 끕니다**(따로 메일 서버를 붙이지 않으면 확인 메일이 가입자에게 가지 않습니다).
5. Authentication → URL Configuration: Site URL은 Vercel 주소, Redirect URLs에 `https://<vercel-주소>/auth/callback`과 `http://localhost:5173/auth/callback`을 넣습니다.
6. Storage에 `spine-submissions`(비공개), `spines`(공개) 버킷이 생겼는지 확인합니다(schema.sql 6절이 만듭니다. 따로 만들 필요가 없습니다).
7. Project Settings → API Keys에서 프로젝트 주소, Publishable key, Secret key를 적어 둡니다(옛 이름으로는 anon key, service_role key이고 그 값을 넣어도 됩니다).

SQL Editor 대신 명령으로 실행할 수도 있습니다. Connect → Session pooler의 연결 문자열(DB 비밀번호 포함)이 필요합니다.

```bash
cd local && npm install
DATABASE_URL="postgresql://postgres.<project-ref>:<DB 비밀번호>@<호스트>:5432/postgres" \
  node apply-sql.mjs ../supabase/schema.sql ../supabase/seed.sql ../supabase/rls-verify.sql
```

### 2. Render (서버)

저장소를 연결해 `render.yaml`(New → Blueprint)로 만들거나, 직접 만들 때는 아래 값을 씁니다.

| 항목 | 값 |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

| 환경 변수 | 값 |
| --- | --- |
| `SUPABASE_URL` | Supabase 프로젝트 주소 (`https://<project-ref>.supabase.co`) |
| `SUPABASE_SECRET_KEY` | Secret key (서버 전용. 화면에는 넣지 않습니다) |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key (회원 권한·방문자 권한 요청에 씁니다. 꼭 필요합니다) |
| `CLIENT_URL` | Vercel 주소 (끝에 `/` 없이. 여러 개면 쉼표로). 이 주소에서 온 요청만 받습니다 |
| `STORAGE_DRIVER` | `supabase` |
| `NODE_ENV` | `production` |

`PORT`는 Render가 넣어 주므로 적지 않습니다. 배포되면 `https://<render-주소>/health`가 `{"status":"ok"}`로 답합니다.
무료 서버는 한동안 요청이 없으면 잠들어, 깨어나는 첫 요청이 1분 가까이 걸릴 수 있습니다. 잠들지 않도록 `.github/workflows/keep-warm.yml`이 10분마다 `/health`를 부르고(저장소의 Actions가 켜져 있어야 합니다), 화면도 열리자마자 서버를 한 번 깨웁니다.

### 3. Vercel (화면)

| 항목 | 값 |
| --- | --- |
| Root Directory | `client` |
| Framework | Vite (`client/vercel.json`에 빌드 명령·출력 폴더·주소 되돌리기가 설정되어 있음) |

| 환경 변수 | 값 |
| --- | --- |
| `VITE_API_BASE_URL` | Render 주소 (끝에 `/` 없이) |
| `VITE_SUPABASE_URL` | Supabase 프로젝트 주소 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `VITE_SITE_URL` (선택) | 화면의 배포 주소. 링크를 공유했을 때 보이는 미리보기 그림(`og.png`)과 대표 주소(canonical)에 씁니다. 적지 않으면 Vercel의 운영 주소가 들어갑니다 |

`VITE_*` 값은 빌드할 때 화면 코드에 들어가므로, 값을 바꾸면 다시 배포해야 합니다. Vercel 주소가 정해지면 Render의 `CLIENT_URL`과 Supabase의 Site URL·Redirect URLs를 그 주소로 맞춥니다.

### 4. 예시 데이터와 관리자

내 컴퓨터의 `server` 폴더에서 실행합니다. 로컬 개발용 `server/.env`는 `local/` 묶음이 고쳐 쓰므로, 배포용 값은 다른 파일에 둡니다(`.env.*` 파일은 커밋되지 않습니다).

```bash
cd server
# 1) 배포용 값을 적은 파일을 만듭니다 (SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY 세 줄)
cp .env.example .env.production.local   # 만든 뒤 세 값을 실제 값으로 고칩니다

# 2) 연결 확인: 표 10개가 읽히는지
DOTENV_CONFIG_PATH=.env.production.local npm run db:check

# 3) 예시 회원 22명과 책장·감상평·팔로우·추천·책등 제보 (한 번만. seed.sql을 먼저 실행해야 합니다)
DOTENV_CONFIG_PATH=.env.production.local DEMO_ACCOUNTS_FILE=.env.demo-accounts.production.local npm run demo:seed

# 4) 가입한 내 계정을 관리자로
DOTENV_CONFIG_PATH=.env.production.local npm run change-user-type -- <가입한 이메일> admin
```

- 예시 계정의 이메일과 비밀번호는 `server/.env.demo-accounts.production.local`에 저장됩니다(예시 관리자 계정 포함). 이 명령은 예스24를 부르지 않습니다.
- 예시 계정이 이미 있으면 `demo:seed`는 아무것도 바꾸지 않고 멈춥니다.
- 예시 문장(윤동주 시집의 구절 3개)만 따로 넣으려면 `DOTENV_CONFIG_PATH=.env.production.local npm run demo:quotes`를 실행합니다. 이미 있으면 다시 넣지 않습니다.
- **예시 데이터를 새 설계도로 바꿔 넣기**: 이미 예시 계정이 있는 DB에서는 `demo:reseed`를 씁니다. 예시 계정(설계도의 이메일 22개)의 책장·감상평·좋아요·팔로우·추천·제보·문장만 지우고 새로 넣으며, 계정과 비밀번호는 그대로 둡니다. 예시 계정이 아닌 회원의 계정·책장·감상평·문장과 그들이 꽂은 책은 건드리지 않고, 아무도 꽂지 않게 된 옛 책만 지웁니다(제보 승인으로 책등이 바뀐 책은 남김). 여러 번 실행해도 결과가 같습니다.

  ```bash
  DOTENV_CONFIG_PATH=.env.production.local npm run demo:reseed              # 미리 보기: 무엇을 지우고 넣을지만 출력
  DOTENV_CONFIG_PATH=.env.production.local npm run demo:reseed -- --apply   # 실제로 바꿈: 표마다 전후 행 수와 "예시 계정이 아닌 회원의 데이터가 그대로"인지 출력
  ```

  예시 계정이 아닌 회원이 예시 감상평·문장에 누른 좋아요는 그 글이 새로 써지면서 함께 사라집니다(몇 개인지 실행 전에 알려 줍니다).

### 5. Google · 네이버 로그인 (선택)

- **Google**: Google Cloud에서 웹 OAuth 클라이언트를 만들고 리디렉션 URI에 `https://<project-ref>.supabase.co/auth/v1/callback`을 넣습니다. 만든 Client ID·Secret을 Supabase → Providers → Google에 등록합니다.
- **네이버**: NAVER Developers에서 앱을 만들고 Callback URL에 위와 같은 Supabase 주소를 넣습니다. `server/.env.production.local`에 `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`을 넣고 `DOTENV_CONFIG_PATH=.env.production.local npm run auth:setup-naver`를 실행하면 Supabase에 네이버 OIDC 공급자(`custom:naver`)가 등록됩니다.
- 등록되면 로그인 화면의 버튼이 자동으로 켜집니다(서버가 `GET /api/auth/providers`로 상태를 알려 줍니다). 등록하지 않은 방식의 버튼은 꺼진 채 "아직 연결되지 않았습니다"로 보이고, 서버가 상태를 확인하지 못하면 이메일 로그인만 보입니다.

### 배포한 뒤 확인할 것

- `https://<render-주소>/health`, `https://<render-주소>/api/books?limit=1`이 답하는지.
- 화면에서 가입 → 책 검색 → 꽂기. 배포한 서버에서 예스24가 요청을 막으면 검색 창에 "예스24에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."가 나오고, 이미 등록된 책(시드 258권)과 책장·감상평·추천은 그대로 쓸 수 있습니다.
- `cd server && API_URL=https://<render-주소> DOTENV_CONFIG_PATH=.env.production.local npm run verify:flow`로 전체 흐름을 한 번에 확인할 수 있습니다. 임시 계정 3개로만 쓰고 끝나면 지우며, 승인 시험에 쓴 책은 원래 값으로 되돌리고 표마다 행 수가 시작 전과 같은지까지 확인합니다. 도는 1~2분 동안은 인기 목록 등에 검증용 글이 잠깐 보일 수 있으니 시연 중에는 돌리지 않습니다.

## 책 정보 출처

책 정보와 표지·책등 이미지의 출처는 예스24(yes24.com)이며, 서버가 검색어와 상품번호로만 요청합니다. 과제 시연 범위를 넘어 공개 서비스로 운영하려면 예스24의 이용 조건을 확인해야 합니다.
예시 책 목록은 세 단계로 다시 만들 수 있습니다(모두 `server` 폴더에서). 요청 사이를 1.1초 이상 띄우고, 이미 받은 목록과 책은 다시 받지 않습니다.

```bash
npm run seed:bestsellers   # 예스24 베스트셀러(종합 + 16개 분야)에서 단행본을 골라 supabase/bestsellers.json에 저장. 세트·굿즈·수험서·잡지·일력 등은 제외
npm run seed:plan          # 회원 22명의 취향에 맞춰 책장·감상평·추천을 구성(scripts/demo-shelves.json). 예스24를 부르지 않음
npm run seed:build         # supabase/seed.sql과 seed-books.json을 다시 씀
```

## 폰트

- 이 페이지에는 리디주식회사에서 제공한 리디바탕 글꼴이 사용되어 있습니다.
- 책등 글자에는 (주)부크크에서 제공한 부크크 고딕 글꼴이 사용되어 있습니다.

| 쓰는 곳 | 폰트 | 저작권 · 라이선스 |
| --- | --- | --- |
| 제목(로고, 화면 제목, 책 제목) | 리디바탕 (`client/public/fonts/RIDIBatang.otf`) | Copyright © 2019 RIDI & Sandoll. SIL Open Font License 1.1 (`client/public/fonts/RIDIBatang-LICENSE.txt`) |
| 책등 위 글자 | 부크크 고딕 Bold (`client/public/fonts/BookkGothic_Bold.ttf`) | © (주)부크크. 무료 사용, 수정 불가, 유료 판매 금지 (`client/public/fonts/BookkGothic-LICENSE.txt`) |
| 버튼·본문 | Noto Sans KR (`@fontsource/noto-sans-kr` 패키지) | SIL Open Font License 1.1 |

폰트 파일은 받은 그대로(수정·서브셋·형식 변환 없이) 싣고, 외부 폰트 CDN은 쓰지 않습니다.
