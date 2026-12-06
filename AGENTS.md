# 책등: AI 작업 지침

책등은 다른 사람의 책장을 책등으로 구경하고, 내 책장에 읽을 책과 읽은 책을 꽂아 기록하는 웹 서비스입니다
(아주대 "실전웹사이트개발" 기말 프로젝트). 무엇을 만드는지는 `docs/스펙.md`, 왜 이렇게 나눴는지는 `docs/설계.md`,
어디에 무엇이 있는지는 `docs/구조요약.md`, 위험과 막은 방법은 `docs/보안.md`에 있습니다.

## 폴더

```
client/     화면. React 19 + Vite(JavaScript, .jsx). Vercel에 배포
server/     API 서버. Express 5 + TypeScript. Render에 배포
supabase/   schema.sql(표·함수·RLS·권한) · seed.sql(책 목록) · rls-verify.sql(권한 검증)
local/      Docker 없이 Supabase 자리를 대신하는 개발용 묶음(PostgreSQL + PostgREST + 이메일 로그인 대역)
docs/       스펙 · 설계 · 구조요약 · 보안 · 스크린샷
```

## 실행과 테스트

```bash
cd local  && npm start          # 로컬 DB 묶음(54321). 데이터를 지우고 새로: npm run reset
cd server && npm run dev        # API 서버(3000)
cd client && npm run dev        # 화면(5173)
cd server && npm run demo:seed  # 예시 회원 22명과 책장(처음 한 번)

cd server && npx tsc --noEmit && npm test   # 타입 검사, jest + PGlite SQL 테스트
cd server && npm run verify:flow            # 띄워 둔 서버에 실제 요청(임시 계정으로만 쓰고 끝나면 지움)
cd client && npm test && npm run lint && npm run build
```

## 꼭 지킬 것

- **계층**: 서버는 `routes → controllers → services → models` 순서로만 부릅니다. routes는 주소와 권한 문,
  controllers는 요청·응답 모양, services는 입력 검증과 업무 규칙, models는 DB 질의(표마다 한 파일)입니다.
  services에서 Supabase를 직접 부르지 않습니다.
- **DB 변경은 `supabase/schema.sql` 한 파일에서** 합니다. 여러 번 실행해도 되는 모양(`if not exists`,
  `create or replace`, `drop policy if exists`)을 지키고, DB 함수 이름은 `chaekdeung_`로 시작합니다.
  열이나 함수를 바꾸면 `server/src/types/database.types.ts`와 `server/tests/schema.postgres.ts`도 함께 고칩니다.
- **RLS**: 모든 표에 RLS를 켭니다. 회원이 자기 데이터를 쓰는 요청은 서버 키가 아니라 요청자의 토큰으로
  보냅니다(`getUserSupabase`, 함수 이름이 `…As`로 끝남). 서버 키(`getSupabase`)는 공개 조회·예스24에서 읽은 책
  저장·승인 함수·집계에만 씁니다. 누구의 요청인지는 요청 본문이 아니라 검증한 토큰에서만 정합니다.
- **새 표·열·함수에는 권한(GRANT)도 함께** 정합니다. 회원에게는 필요한 열만 열어 주고, 관리용 함수는
  `service_role`만 실행하게 합니다(schema.sql 5절).
- **디자인 값은 `client/src/styles/theme.js` 한 곳**에 둡니다. 화면과 부품에 색·크기·시간 값을 직접 적지 않습니다.
  공용 부품은 `client/src/components/ui.jsx`, 서버 호출은 `client/src/services/api.js`에만 둡니다.
- **움직임은 `transform`과 `opacity`로만** 만듭니다(책 뽑기, 순서 바꾸기). 폭·위치 속성을 프레임마다 바꾸지 않습니다.
- **화면 글과 문서는 쉬운 한국어로** 씁니다. 오류 안내는 무엇이 잘못됐고 어떻게 하면 되는지를 말합니다.
- **고친 뒤에는 테스트를 돌리고**, 문서에 적힌 개수(표·함수·API·테스트)가 달라졌으면 실제로 세어 고칩니다.

## 하지 말 것

- **`.env`, `.env.*`, `local/.data/keys.json`, `server/.env.demo-accounts*.local`은 읽지도, 출력하지도, 커밋하지도 않습니다.**
  필요한 값의 이름은 `server/.env.example`, `client/.env.example`에 있습니다. 서버 키(Secret key)를 `VITE_*`에 넣지 않습니다.
- `docs/reference/`, `docs/design/`(남의 디자인·화면 녹화·예스24 사진이 든 그림)은 git에 올리지 않습니다.
- 예스24에는 서버(`server/src/yes24/`)만 요청합니다. 받는 입력은 검색어와 상품번호뿐이고, 요청은 한 번에 하나씩
  간격을 두고 보냅니다. 한꺼번에 많이 받을 때는 초당 1건 이하로 늦추고(`slowDownYes24`), 한 번 받은 결과는
  `supabase/seed-books.json`처럼 파일로 남겨 다시 씁니다. 테스트에서는 예스24를 부르지 않습니다.
- 회원이 책 정보(제목·이미지 주소)를 직접 써넣는 길을 만들지 않습니다. 책은 서버가 예스24에서 읽어 넣습니다.
- 응답에 이메일을 싣지 않습니다(본인의 `GET /api/auth/me`와 관리자의 회원 목록만 예외).
- 새 라이브러리를 넣기 전에 이미 있는 것으로 되는지 확인합니다. 넣었다면 `docs/설계.md`의
  "실습과 다르게 한 부분"에 이유를 한 줄 적습니다.
- 폰트 파일(`client/public/fonts/`)은 수정·서브셋·형식 변환을 하지 않습니다(라이선스 조건).
- 배포한 서버에 `verify:flow`를 돌릴 때는 시연 중을 피합니다(도는 동안 인기 목록에 검증용 글이 잠깐 보입니다).
- Supabase의 관리용 주소(`/auth/v1/admin/…`)를 직접 부를 때는 `apikey`와 함께 `Authorization: Bearer <서버 키>`를 보냅니다.

## 커밋

- 한 커밋에는 한 가지 일을 담고, 메시지는 한국어로 무엇을 왜 바꿨는지 적습니다.
- `main`은 항상 배포할 수 있는 상태로 둡니다(테스트 통과, `npm run build` 성공).
