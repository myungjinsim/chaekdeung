import "dotenv/config";
import { randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { getSupabase } from "../src/config/supabase";
import { getSpineStorage } from "../src/services/storage.service";

// 실행 중인 API 서버에 실제 HTTP 요청을 보내 서비스의 전체 흐름과 권한을 확인합니다.
//   예스24 검색(실제 응답) → 꽂기(읽을 책) → 다 읽음 → 감상평 → 좋아요 → 인기 TOP
//   → 남의 책장 보기·팔로우 → 남의 책장에서 꽂기 → 추천 → 주인이 꽂기
//   → 책등 사진 제보 → 관리자 승인
// 이 실행에서 만든 임시 계정 세 개(회원A·회원B·관리자)와 그 데이터는 끝나면 지웁니다.
// 원래 있던 데이터는 건드리지 않습니다: 책등 승인을 시험한 책은 원래 값으로 되돌리고 올린 사진도 지우며,
// 끝난 뒤 표마다 행 수가 시작 전과 같은지 확인합니다. 그래서 배포한 서버를 상대로도 돌릴 수 있습니다.
//   npm run verify:flow            (API 주소 기본값 http://localhost:3000, API_URL로 바꿀 수 있음)
//   API_URL=https://<서버 주소> DOTENV_CONFIG_PATH=.env.production.local npm run verify:flow
const API = (process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, "");
const SEARCH_QUERY = process.env.VERIFY_QUERY ?? "모순 양귀자";

type Result = { status: number; body: any; headers: Headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
let passed = 0;
let failed = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`  ${ok ? "✔" : "✘"} ${label}${detail ? ` — ${detail}` : ""}`);
}
async function api(method: string, path: string, token?: string, body?: unknown, raw?: { type: string; bytes: Buffer }): Promise<Result> {
  const response = await fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(raw ? { "Content-Type": raw.type } : body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: raw ? new Uint8Array(raw.bytes) : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: response.status, body: parsed, headers: response.headers };
}

// 시험용 책등 사진: 세로로 긴 단색 PNG
function spinePng(width = 110, height = 1000): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height, 0x66);
  for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0;
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function main() {
  const url = process.env.SUPABASE_URL!;
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!publishable) throw new Error("서버 .env에 SUPABASE_PUBLISHABLE_KEY가 필요합니다.");
  const health = await api("GET", "/health").catch(() => null);
  if (health?.status !== 200) throw new Error(`${API} 에서 API 서버가 응답하지 않습니다. 먼저 npm run dev로 서버를 띄우세요.`);

  const service = getSupabase();
  const run = `verify-${Date.now()}-${randomBytes(3).toString("hex")}`;
  const password = `V1!${randomBytes(18).toString("base64url")}`;
  const ids: Record<string, string> = {};
  const tokens: Record<string, string> = {};
  // 되돌릴 것들: 승인 시험으로 책등이 바뀐 책(원래 값), 공개 저장소에 올라간 사진, 검색으로 새로 들어온 책
  type SpineFields = { has_spine: boolean; spine_url: string; spine_width_px: number | null; spine_height_px: number | null; spine_submitted_by: string | null };
  const booksToRestore = new Map<number, SpineFields>();
  const publishedImages: string[] = [];
  const addedBookIds: number[] = [];
  const TABLES = ["profiles", "books", "shelf_items", "reviews", "review_likes", "quotes", "quote_likes", "shelf_follows", "recommendations", "spine_submissions"] as const;
  const countRows = async () => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      const { count, error } = await service.from(table).select("*", { count: "exact", head: true });
      if (error) throw new Error(`${table} 행 수를 세지 못했습니다: ${error.message}`);
      counts[table] = count ?? 0;
    }
    return counts;
  };
  const before = await countRows();

  try {
    // ── 계정: 이메일 가입(관리자 API)과 이메일·비밀번호 로그인 ────────────────
    console.log("\n[1] 이메일 로그인");
    for (const [role, name] of [["a", "검증 회원A"], ["b", "검증 회원B"], ["admin", "검증 관리자"]]) {
      const email = `${run}-${role}@example.com`;
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
      if (created.error) throw created.error;
      ids[role] = created.data.user.id;
      const browser = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const signedIn = await browser.auth.signInWithPassword({ email, password });
      if (signedIn.error) throw signedIn.error;
      tokens[role] = signedIn.data.session!.access_token;
    }
    const roleChange = await service.rpc("chaekdeung_set_user_type", { p_user_id: ids.admin, p_user_type: "admin" });
    if (roleChange.error) throw roleChange.error;
    const me = await api("GET", "/api/auth/me", tokens.a);
    check("이메일·비밀번호로 로그인하고 내 정보를 받는다", me.status === 200 && me.body.data.user.name === "검증 회원A" && me.body.data.user.userType === "user");
    const providers = await api("GET", "/api/auth/providers");
    check("로그인 방식 상태(이메일·Google·네이버)를 알려 준다", providers.status === 200 && providers.body.data.email.enabled === true, `google=${providers.body.data?.google?.enabled}, naver=${providers.body.data?.naver?.enabled}`);

    // ── 비회원: 읽기만 ───────────────────────────────────────────────────────
    console.log("\n[2] 비회원 권한");
    const guestBooks = await api("GET", "/api/books?limit=5");
    check("비회원이 책 목록을 읽는다", guestBooks.status === 200 && guestBooks.body.data.items.length > 0, `${guestBooks.body.data?.total}권`);
    check("비회원은 인기 TOP을 읽는다", (await api("GET", "/api/books/popular")).status === 200 && (await api("GET", "/api/reviews/popular")).status === 200);
    for (const [method, path] of [["GET", "/api/shelf"], ["POST", "/api/shelf"], ["GET", "/api/books/search?q=책"], ["POST", "/api/reviews"], ["POST", "/api/follows"], ["POST", "/api/recommendations"], ["GET", "/api/users/all"]])
      check(`비회원의 ${method} ${path} 는 401`, (await api(method, path, undefined, method === "GET" ? undefined : {})).status === 401);

    // ── 검색 → 꽂기 → 다 읽음 ────────────────────────────────────────────────
    console.log("\n[3] 책 검색(예스24 실제 응답) → 꽂기 → 다 읽음");
    const search = await api("GET", `/api/books/search?q=${encodeURIComponent(SEARCH_QUERY)}`, tokens.a);
    const found = search.body?.data?.[0];
    check("예스24 검색 결과를 받는다", search.status === 200 && Boolean(found?.goodsNo), found ? `'${found.title}' (${found.author}, ${found.publisher}), 상품번호 ${found.goodsNo}` : JSON.stringify(search.body));
    const known = await service.from("books").select("id").eq("yes24_goods_no", found.goodsNo).maybeSingle();
    const added = await api("POST", "/api/shelf", tokens.a, { goodsNo: found.goodsNo });
    const item = added.body.data;
    // 검색한 책이 목록에 없던 책이면 이 실행이 새로 넣은 것이므로 끝날 때 지웁니다.
    if (!known.data && item?.book?.id) addedBookIds.push(item.book.id);
    check("꽂으면 '읽을 책'(무채색)으로 들어가고 책 정보가 채워진다", added.status === 201 && item.status === "to_read" && item.finishedAt === null && item.book.title.length > 0, `쪽수 ${item?.book.pageCount}, 크기 ${item?.book.widthMm}×${item?.book.heightMm}×${item?.book.thicknessMm}mm, 책등 사진 ${item?.book.hasSpine ? "있음" : "없음"}, 대표색 ${item?.book.color}`);
    check("같은 책을 두 번 꽂을 수 없다", (await api("POST", "/api/shelf", tokens.a, { goodsNo: found.goodsNo })).status === 409);
    const done = await api("PUT", `/api/shelf/${item.id}`, tokens.a, { status: "done" });
    check("'다 읽음'으로 바꾸면 다 읽은 날이 기록된다", done.status === 200 && done.body.data.status === "done" && Boolean(done.body.data.finishedAt), `다 읽은 날 ${done.body.data?.finishedAt}`);
    check("읽기 상태 필터가 동작한다", (await api("GET", "/api/shelf?status=done", tokens.a)).body.data.length === 1 && (await api("GET", "/api/shelf?status=to_read", tokens.a)).body.data.length === 0);
    check("다른 회원은 이 책의 상태를 바꾸거나 뺄 수 없다(403)", (await api("PUT", `/api/shelf/${item.id}`, tokens.b, { status: "to_read" })).status === 403 && (await api("DELETE", `/api/shelf/${item.id}`, tokens.b)).status === 403);

    // ── 감상평 → 좋아요 → 인기 TOP ──────────────────────────────────────────
    console.log("\n[4] 감상평 → 좋아요 → 인기 TOP");
    const bookId = item.book.id as number;
    check("책장에 없는 책에는 감상평을 쓸 수 없다(400)", (await api("POST", "/api/reviews", tokens.b, { bookId, body: "꽂지 않은 책" })).status === 400);
    const review = await api("POST", "/api/reviews", tokens.a, { bookId, body: `${run} 검증용 감상평입니다.`, rating: 5 });
    check("책 상세에서 감상평을 쓴다", review.status === 201 && review.body.data.authorName === "검증 회원A");
    const publicReviews = await api("GET", `/api/reviews?bookId=${bookId}`);
    check("비회원이 그 책의 감상평을 읽는다", publicReviews.body.data.some((entry: { id: number }) => entry.id === review.body.data.id));
    check("다른 회원은 감상평을 고치거나 지울 수 없다(403)", (await api("PUT", `/api/reviews/${review.body.data.id}`, tokens.b, { body: "남이 고침" })).status === 403 && (await api("DELETE", `/api/reviews/${review.body.data.id}`, tokens.b)).status === 403);
    check("자기 감상평에는 좋아요를 누를 수 없다(403)", (await api("POST", `/api/reviews/${review.body.data.id}/like`, tokens.a)).status === 403);
    const like = await api("POST", `/api/reviews/${review.body.data.id}/like`, tokens.b);
    const likeAgain = await api("POST", `/api/reviews/${review.body.data.id}/like`, tokens.b);
    check("다른 회원이 좋아요를 누르면 1이 되고, 두 번 눌러도 1이다", like.body.data.likeCount === 1 && likeAgain.body.data.likeCount === 1);
    const topReviews = await api("GET", "/api/reviews/popular?limit=50");
    // 예시 감상평이 많으면 좋아요 1개로는 50위 안에 못 들 수 있으므로, 순서와 "밀려난 이유"를 함께 봅니다.
    const ranked = topReviews.body.data as { id: number; likeCount: number }[];
    const inOrder = ranked.every((entry, index) => index === 0 || ranked[index - 1].likeCount >= entry.likeCount);
    const listed = ranked.some((entry) => entry.id === review.body.data.id) || (ranked.length === 50 && ranked[49].likeCount >= 1);
    check("좋아요 많은 감상평 TOP은 좋아요가 많은 순서이고, 좋아요를 받은 감상평이 들어간다", inOrder && listed, `${ranked.length}편, 1위 좋아요 ${ranked[0]?.likeCount}`);
    const topBooks = await api("GET", "/api/books/popular?limit=50");
    const detail = await api("GET", `/api/books/${bookId}`);
    // 예시 책장이 많으면 한 번 꽂은 책은 50위 안에 못 들 수 있으므로, 순서와 "밀려난 이유"를 함께 봅니다.
    const rankedBooks = topBooks.body.data as { id: number; shelfCount: number }[];
    const booksInOrder = rankedBooks.every((entry, index) => index === 0 || rankedBooks[index - 1].shelfCount >= entry.shelfCount);
    const bookListed = rankedBooks.some((entry) => entry.id === bookId) || (rankedBooks.length === 50 && rankedBooks[49].shelfCount >= detail.body.data.shelfCount);
    check("가장 많이 꽂힌 책 TOP은 많이 꽂힌 순서이고, 꽂은 책이 들어간다", booksInOrder && bookListed, `${rankedBooks.length}권, 1위 ${rankedBooks[0]?.shelfCount}명`);
    check("책 상세에 꽂은 사람 수와 감상평 수가 나온다", detail.body.data.shelfCount >= 1 && detail.body.data.reviewCount >= 1, `${detail.body.data.shelfCount}명이 꽂음, 감상평 ${detail.body.data.reviewCount}편`);

    // ── 문장 모으기 ──────────────────────────────────────────────────────────
    console.log("\n[4-1] 문장 모으기 → 좋아요");
    const quoteMark = `문장-${run}`;
    const quote = await api("POST", "/api/quotes", tokens.a, { bookId, body: `${quoteMark} 첫째 문장`, page: 92 });
    const secondQuote = await api("POST", "/api/quotes", tokens.a, { bookId, body: `${quoteMark} 둘째 문장` });
    check("내 책장에 꽂은 책에 문장을 여러 개 남긴다(쪽수는 선택)", quote.status === 201 && quote.body.data.page === 92 && quote.body.data.authorName === "검증 회원A" && secondQuote.status === 201 && secondQuote.body.data.page === null);
    check("책장에 없는 책에는 문장을 남길 수 없다(400)", (await api("POST", "/api/quotes", tokens.b, { bookId, body: "꽂지 않은 책의 문장" })).status === 400);
    check(
      "문장은 1~500자, 쪽수는 1~9999만 받는다(400)",
      (await api("POST", "/api/quotes", tokens.a, { bookId, body: "가".repeat(501) })).status === 400 &&
        (await api("POST", "/api/quotes", tokens.a, { bookId, body: "   " })).status === 400 &&
        (await api("POST", "/api/quotes", tokens.a, { bookId, body: "쪽수", page: 0 })).status === 400,
    );
    const bookQuotes = await api("GET", `/api/quotes?bookId=${bookId}`);
    const memberQuotes = await api("GET", `/api/quotes?userId=${ids.a}`);
    check(
      "비회원이 그 책에서 모인 문장과 그 회원이 모은 문장을 읽는다(이메일 없음, 어느 책인지 함께)",
      bookQuotes.status === 200 &&
        bookQuotes.body.data.filter((entry: { body: string }) => entry.body.startsWith(quoteMark)).length === 2 &&
        memberQuotes.status === 200 &&
        memberQuotes.body.owner?.name === "검증 회원A" &&
        memberQuotes.body.data.length === 2 &&
        memberQuotes.body.data[0].book?.id === bookId &&
        !JSON.stringify([bookQuotes.body, memberQuotes.body]).includes("@example.com"),
    );
    check("다른 회원은 남의 문장을 지울 수 없고(403), 자기 문장에는 좋아요를 누를 수 없다(403)", (await api("DELETE", `/api/quotes/${quote.body.data.id}`, tokens.b)).status === 403 && (await api("POST", `/api/quotes/${quote.body.data.id}/like`, tokens.a)).status === 403);
    const quoteLike = await api("POST", `/api/quotes/${quote.body.data.id}/like`, tokens.b);
    const quoteLikeAgain = await api("POST", `/api/quotes/${quote.body.data.id}/like`, tokens.b);
    check("다른 회원이 좋아요를 누르면 1이 되고 두 번 눌러도 1이며, 좋아요 많은 문장이 먼저 나온다", quoteLike.body.data?.likeCount === 1 && quoteLikeAgain.body.data?.likeCount === 1 && (await api("GET", `/api/quotes?bookId=${bookId}`)).body.data[0].id === quote.body.data.id && (await api("GET", "/api/quotes/liked", tokens.b)).body.data.includes(quote.body.data.id));
    const shelfWithQuotes = (await api("GET", "/api/shelf", tokens.a)).body.data;
    check("내 책장과 남이 보는 책장에 모은 문장 수가 함께 온다", shelfWithQuotes[0]?.quoteCount === 2 && (await api("GET", `/api/shelves/${ids.a}`)).body.data.quoteCount === 2);
    check("본인은 자기 문장을 지운다", (await api("DELETE", `/api/quotes/${secondQuote.body.data.id}`, tokens.a)).status === 204 && (await api("GET", `/api/quotes?userId=${ids.a}`)).body.data.length === 1);

    // ── 남의 책장 보기, 팔로우, 남의 책장에서 꽂기 ───────────────────────────
    console.log("\n[5] 남의 책장 보기 · 팔로우 · 남의 책장에서 꽂기");
    const guestView = await api("GET", `/api/shelves/${ids.a}`);
    check("비회원이 다른 회원의 책장을 읽는다(닉네임과 책만, 이메일 없음)", guestView.status === 200 && guestView.body.data.ownerName === "검증 회원A" && guestView.body.data.items.length === 1 && !JSON.stringify(guestView.body).includes("@example.com"));
    check("없는 회원의 주소와 모양이 다른 주소는 404", (await api("GET", "/api/shelves/99999999-9999-4999-8999-999999999999")).status === 404 && (await api("GET", "/api/shelves/abc")).status === 404);
    const random = await api("GET", "/api/shelves/random", tokens.a);
    check("첫 화면의 무작위 책장은 내 책장이 아니다", random.status === 200 && (random.body.data === null || random.body.data.ownerId !== ids.a), random.body.data ? `'${random.body.data.ownerName}'의 책장 ${random.body.data.items.length}권` : "조건에 맞는 책장 없음");
    const follow = await api("POST", "/api/follows", tokens.b, { ownerId: ids.a });
    check("다른 회원의 책장을 팔로우한다", follow.status === 201 && Number.isInteger(follow.body.data.followId));
    check("자기 책장은 팔로우할 수 없다(400)", (await api("POST", "/api/follows", tokens.a, { ownerId: ids.a })).status === 400);
    const followed = await api("GET", "/api/follows", tokens.b);
    check("팔로우한 책장 모아 보기에 그 책장이 책과 함께 나온다", followed.body.data[0]?.ownerId === ids.a && followed.body.data[0]?.ownerName === "검증 회원A" && followed.body.data[0]?.items.length === 1);
    check("팔로우하면 그 책장의 팔로워 수가 1이 되고, 내가 팔로우 중임이 표시된다", (await api("GET", `/api/shelves/${ids.a}`, tokens.b)).body.data.followerCount === 1 && (await api("GET", `/api/shelves/${ids.a}`, tokens.b)).body.data.viewer.followId === follow.body.data.followId);
    const fromShelf = await api("POST", "/api/shelf", tokens.b, { bookId, fromOwnerId: ids.a });
    check("남의 책장에서 본 책을 내 책장에 꽂으면 발견한 곳이 남는다", fromShelf.status === 201 && fromShelf.body.data.foundFrom?.name === "검증 회원A");

    // ── 닉네임으로 책장 찾기 ─────────────────────────────────────────────────
    console.log("\n[5-1] 닉네임으로 책장 찾기");
    type FoundShelf = { ownerId: string; ownerName: string; bookCount: number; viewer: { followId: number | null; isOwner: boolean }; items: unknown[] };
    const findShelves = async (q: string, token?: string) => api("GET", `/api/shelves?q=${encodeURIComponent(q)}`, token);
    const foundShelves = await findShelves("증 회원");
    const foundA = (foundShelves.body.data as FoundShelf[] | undefined)?.find((entry) => entry.ownerId === ids.a);
    check(
      "비회원이 닉네임의 일부로 책장을 찾는다(책 수와 앞쪽 책이 함께 오고, 책이 없는 책장과 이메일은 나오지 않는다)",
      foundShelves.status === 200 &&
        foundA?.ownerName === "검증 회원A" &&
        foundA.bookCount === 1 &&
        foundA.items.length === 1 &&
        !(foundShelves.body.data as FoundShelf[]).some((entry) => entry.ownerId === ids.admin) &&
        !JSON.stringify(foundShelves.body).includes("@example.com"),
      `${foundShelves.body.data?.length}개`,
    );
    const foundByB = ((await findShelves("검증 회원A", tokens.b)).body.data as FoundShelf[]).find((entry) => entry.ownerId === ids.a);
    check("로그인하고 찾으면 내가 팔로우 중인 책장인지 함께 온다", foundByB?.viewer.followId === follow.body.data.followId && foundByB?.viewer.isOwner === false);
    check("검색어가 비었거나 20자를 넘으면 400, 이메일로는 찾을 수 없다", (await findShelves("  ")).status === 400 && (await findShelves("가".repeat(21))).status === 400 && (await findShelves("example.com")).body.data.length === 0);

    // ── 추천 → 책장 주인이 꽂기 (회원 간 승인) ───────────────────────────────
    console.log("\n[6] 책 추천 → 책장 주인이 꽂기 (회원 간 승인 트랜잭션)");
    const catalog = (await api("GET", "/api/books?limit=60")).body.data.items as { id: number; goodsNo: number; title: string; hasSpine: boolean }[];
    const other = catalog.find((book) => book.id !== bookId && book.hasSpine)!;
    const memoMark = `메모-${run}`;
    check("자기 책장에는 책을 추천할 수 없다(400)", (await api("POST", "/api/recommendations", tokens.a, { ownerId: ids.a, goodsNo: other.goodsNo, memo: "내 책장" })).status === 400);
    check("이미 그 책장에 꽂힌 책은 추천할 수 없다(409)", (await api("POST", "/api/recommendations", tokens.b, { ownerId: ids.a, goodsNo: found.goodsNo, memo: "이미 있음" })).status === 409);
    const recommendation = await api("POST", "/api/recommendations", tokens.b, { ownerId: ids.a, goodsNo: other.goodsNo, memo: `${memoMark} 이 책을 좋아하실 것 같아요.` });
    check("남의 책장에 책을 메모와 함께 추천한다", recommendation.status === 201 && recommendation.body.data.status === "pending", `'${other.title}'`);
    check("같은 책을 대기 중에 다시 추천할 수 없다(409)", (await api("POST", "/api/recommendations", tokens.b, { ownerId: ids.a, goodsNo: other.goodsNo, memo: "또" })).status === 409);
    const visitorView = await api("GET", `/api/shelves/${ids.a}`);
    const lying = visitorView.body.data.recommendations[0];
    check("방문자에게는 눕힌 책과 추천한 사람만 보이고 메모는 보이지 않는다", lying?.recommenderName === "검증 회원B" && lying.memo === null && !JSON.stringify(visitorView.body).includes(memoMark));
    check("메모는 책장 주인이 읽는다", (await api("GET", "/api/recommendations/received", tokens.a)).body.data[0]?.memo.includes(memoMark));
    check("쓴 사람이나 관리자가 대신 꽂을 수 없다(403)", (await api("POST", `/api/recommendations/${recommendation.body.data.id}/shelve`, tokens.b)).status === 403 && (await api("POST", `/api/recommendations/${recommendation.body.data.id}/shelve`, tokens.admin)).status === 403);
    const shelved = await api("POST", `/api/recommendations/${recommendation.body.data.id}/shelve`, tokens.a);
    const shelfAfter = (await api("GET", "/api/shelf", tokens.a)).body.data;
    const recommendedItem = shelfAfter.find((entry: { book: { id: number } }) => entry.book.id === other.id);
    check("주인이 꽂으면 추천 상태와 책장이 함께 바뀌고, 누가 추천했는지 남는다", shelved.status === 200 && shelved.body.data.status === "shelved" && recommendedItem?.status === "to_read" && recommendedItem.recommendedBy?.name === "검증 회원B");
    await api("POST", `/api/recommendations/${recommendation.body.data.id}/shelve`, tokens.a);
    check("다시 눌러도 책이 두 번 꽂히지 않는다", (await api("GET", "/api/shelf", tokens.a)).body.data.length === shelfAfter.length);
    check("쓴 사람은 '내가 추천한 책'에서 꽂힘 상태를 본다", (await api("GET", "/api/recommendations/sent", tokens.b)).body.data[0]?.status === "shelved");

    // ── 책 순서 바꾸기 ───────────────────────────────────────────────────────
    console.log("\n[6-1] 책 순서 바꾸기");
    const idsOf = (list: { id: number }[]) => list.map((entry) => entry.id).join(",");
    const bookIdsOf = (list: { book: { id: number } }[]) => list.map((entry) => entry.book.id).join(",");
    const newOrder = [...shelfAfter].reverse();
    const reordered = await api("PUT", "/api/shelf/order", tokens.a, { itemIds: newOrder.map((entry: { id: number }) => entry.id) });
    const ownAfter = (await api("GET", "/api/shelf", tokens.a)).body.data;
    const guestAfter = (await api("GET", `/api/shelves/${ids.a}`)).body.data.items;
    check("바꾼 순서가 한 번의 요청으로 저장되고, 남이 보는 책장도 그 순서다", reordered.status === 200 && idsOf(ownAfter) === idsOf(newOrder) && bookIdsOf(guestAfter) === bookIdsOf(newOrder), `${shelfAfter.length}권`);
    check("다른 회원은 이 책장의 순서를 바꿀 수 없다(403)", (await api("PUT", "/api/shelf/order", tokens.b, { itemIds: newOrder.map((entry: { id: number }) => entry.id) })).status === 403 && idsOf((await api("GET", "/api/shelf", tokens.a)).body.data) === idsOf(newOrder));
    check("책이 빠진 목록은 저장하지 않는다(409)", (await api("PUT", "/api/shelf/order", tokens.a, { itemIds: [newOrder[0].id] })).status === 409);

    // ── 책등 사진 제보 → 관리자 승인 ─────────────────────────────────────────
    console.log("\n[7] 책등 사진 제보 → 관리자 승인 (관리자 승인 트랜잭션)");
    // 책등 사진이 없고, 대기 중인 제보가 걸려 있지 않은 책을 고릅니다. 승인하는 몇 초 동안 다른 사람의 책장에
    // 시험용 사진이 보이지 않도록, 아무 책장에도 꽂혀 있지 않은 책을 먼저 찾습니다.
    const spineless = (await service.from("books").select("id,title,has_spine,spine_url,spine_width_px,spine_height_px,spine_submitted_by").eq("has_spine", false).order("id")).data ?? [];
    const waiting = new Set(((await service.from("spine_submissions").select("book_id").eq("status", "pending")).data ?? []).map((row) => Number(row.book_id)));
    const onShelves = new Set(((await service.from("shelf_items").select("book_id").in("book_id", spineless.map((book) => book.id))).data ?? []).map((row) => Number(row.book_id)));
    const candidates = spineless.filter((book) => book.id !== bookId && !waiting.has(Number(book.id)));
    const bareRow = candidates.find((book) => !onShelves.has(Number(book.id))) ?? candidates[0];
    const bare = bareRow ? { id: Number(bareRow.id), title: bareRow.title } : undefined;
    if (!bare) {
      check("책등 사진이 없고 대기 중인 제보도 없는 책이 있다", false, "그런 책이 없어 책등 사진 제보·승인 단계를 건너뜁니다.");
    } else {
      const image = { type: "image/png", bytes: spinePng() };
      check("책장에 꽂지 않은 책에는 사진을 올릴 수 없다(403)", (await api("POST", `/api/spine-submissions?bookId=${bare.id}`, tokens.a, undefined, image)).status === 403);
      await api("POST", "/api/shelf", tokens.a, { bookId: bare.id });
      check("그림이 아닌 파일은 받지 않는다(415)", (await api("POST", `/api/spine-submissions?bookId=${bare.id}`, tokens.a, undefined, { type: "image/png", bytes: Buffer.from("<script>alert(1)</script>") })).status === 415);
      check("이미 책등 사진이 있는 책에는 올릴 수 없다(409)", (await api("POST", `/api/spine-submissions?bookId=${other.id}`, tokens.a, undefined, image)).status === 409);
      const submission = await api("POST", `/api/spine-submissions?bookId=${bare.id}`, tokens.a, undefined, image);
      check("책등 사진이 없는 내 책에 사진을 올린다", submission.status === 201 && submission.body.data.status === "pending", `'${bare.title}'`);
      check("한 책에 대기 중인 제보는 한 건이다(409)", (await api("POST", `/api/spine-submissions?bookId=${bare.id}`, tokens.a, undefined, image)).status === 409);
      const submissionId = submission.body.data.id as number;
      check("심사 중인 사진은 다른 회원이 볼 수 없고(404) 제보자와 관리자는 본다", (await api("GET", `/api/spine-submissions/${submissionId}/image`, tokens.b)).status === 404 && (await api("GET", `/api/spine-submissions/${submissionId}/image`, tokens.a)).status === 200 && (await api("GET", `/api/spine-submissions/${submissionId}/image`, tokens.admin)).status === 200);
      check("관리자가 아니면 목록을 보거나 승인할 수 없다(403)", (await api("GET", "/api/spine-submissions", tokens.a)).status === 403 && (await api("POST", `/api/spine-submissions/${submissionId}/approve`, tokens.a)).status === 403);
      // 승인하기 전에 이 책의 원래 값을 적어 둡니다. 도중에 멈춰도 finally에서 되돌립니다.
      booksToRestore.set(bare.id, { has_spine: bareRow!.has_spine, spine_url: bareRow!.spine_url, spine_width_px: bareRow!.spine_width_px, spine_height_px: bareRow!.spine_height_px, spine_submitted_by: bareRow!.spine_submitted_by });
      const approved = await api("POST", `/api/spine-submissions/${submissionId}/approve`, tokens.admin);
      const publishedPath = String(approved.body?.data?.spineUrl ?? "").match(/\/spines\/(\d+\/[0-9a-f-]{36}\.\w+)$/)?.[1];
      if (publishedPath) publishedImages.push(publishedPath);
      check("관리자가 승인하면 책이 그 사진을 책등으로 갖는다", approved.status === 200 && approved.body.data.hasSpine === true && /\/spines\/\d+\/[0-9a-f-]{36}\.png$/.test(approved.body.data.spineUrl), approved.body.data?.spineUrl);
      const publicImage = approved.body.data?.spineUrl ? await fetch(approved.body.data.spineUrl) : null;
      check("승인된 사진은 누구나 주소로 볼 수 있다", publicImage?.status === 200 && (publicImage.headers.get("content-type") ?? "").startsWith("image/"));
      const credited = await api("GET", `/api/books/${bare.id}`);
      check("책 상세에 '책등 사진: OO 님'이 남고, 제보는 승인 상태가 된다", credited.body.data.spineCreditName === "검증 회원A" && (await api("GET", "/api/spine-submissions/mine", tokens.a)).body.data[0]?.status === "approved");
    }

    // ── 관리자 ───────────────────────────────────────────────────────────────
    console.log("\n[8] 관리자 권한");
    check("회원은 회원 목록을 볼 수 없고(403) 관리자는 본다", (await api("GET", "/api/users/all", tokens.b)).status === 403 && (await api("GET", "/api/users/all", tokens.admin)).status === 200);
    check("회원은 책 정보를 고칠 수 없다(403)", (await api("PUT", `/api/books/${bookId}`, tokens.b, { title: "회원이 고침" })).status === 403);
    check("관리자는 다른 회원의 감상평을 지울 수 있다", (await api("DELETE", `/api/reviews/${review.body.data.id}`, tokens.admin)).status === 204);
    check("관리자는 다른 회원의 문장을 지울 수 있다", (await api("DELETE", `/api/quotes/${quote.body.data.id}`, tokens.admin)).status === 204 && (await api("GET", `/api/quotes?bookId=${bookId}`)).body.data.every((entry: { id: number }) => entry.id !== quote.body.data.id));
    const lastWords = await api("POST", "/api/reviews", tokens.b, { bookId, body: "정지되기 전에 쓴 감상평" });
    const countBefore = (await api("GET", `/api/books/${bookId}`)).body.data.reviewCount;
    const suspended = await api("PUT", `/api/users/${ids.b}/active`, tokens.admin, { isActive: false });
    check("관리자가 계정을 정지하면 그 회원의 요청이 막힌다(403)", suspended.status === 200 && (await api("GET", "/api/shelf", tokens.b)).status === 403);
    const afterSuspend = (await api("GET", `/api/reviews?bookId=${bookId}`)).body.data;
    check(
      "정지된 회원의 책장은 열리지 않고(404), 그 회원의 감상평은 책 상세 목록과 감상평 수에서 빠진다",
      lastWords.status === 201 &&
        (await api("GET", `/api/shelves/${ids.b}`)).status === 404 &&
        !afterSuspend.some((entry: { id: number }) => entry.id === lastWords.body.data.id) &&
        (await api("GET", `/api/books/${bookId}`)).body.data.reviewCount === countBefore - 1,
      `감상평 ${countBefore}편 → ${countBefore - 1}편`,
    );
    check("정지된 회원의 책장은 책장 찾기에도 나오지 않는다", !((await findShelves("검증 회원")).body.data as FoundShelf[]).some((entry) => entry.ownerId === ids.b));

    // ── 요청 횟수 제한 ───────────────────────────────────────────────────────
    // 같은 검색어는 서버가 10분간 기억하므로, 이 반복은 예스24에 다시 요청하지 않습니다.
    console.log("\n[9] 예스24 검색 횟수 제한");
    // [3]의 첫 검색이 아직 1분 안이면 이 반복에서 19번, 1분이 지났으면(느린 서버) 20번까지 허용됩니다.
    let allowed = 0;
    let blocked = false;
    for (let attempt = 1; attempt <= 25 && !blocked; attempt++) {
      const status = (await api("GET", `/api/books/search?q=${encodeURIComponent(SEARCH_QUERY)}`, tokens.a)).status;
      if (status === 200) allowed += 1;
      else if (status === 429) blocked = true;
    }
    check("한 회원이 1분에 20번 넘게 검색하면 429로 막힌다", blocked && (allowed === 19 || allowed === 20), `이 반복에서 ${allowed}번 허용된 뒤 차단`);
  } finally {
    // 이 실행에서 만든 계정을 지웁니다(책장·감상평·좋아요·팔로우·추천·제보는 함께 지워짐).
    for (const id of Object.values(ids)) await service.auth.admin.deleteUser(id).catch(() => undefined);
    // 승인으로 책에 붙인 시험용 책등 사진은 원래 값으로 되돌리고, 공개 저장소에 올라간 사진도 지웁니다.
    for (const [id, original] of booksToRestore) await service.from("books").update(original).eq("id", id);
    for (const imagePath of publishedImages) {
      await getSpineStorage().unpublish(imagePath).catch(() => undefined);
      await getSpineStorage().removePending(imagePath).catch(() => undefined);
    }
    // 검색으로 새로 들어온 책은, 아무도 꽂거나 추천하지 않았을 때만 지웁니다.
    for (const id of addedBookIds) {
      const inUse =
        ((await service.from("shelf_items").select("id", { count: "exact", head: true }).eq("book_id", id)).count ?? 1) +
        ((await service.from("recommendations").select("id", { count: "exact", head: true }).eq("book_id", id)).count ?? 1);
      if (inUse === 0) await service.from("books").delete().eq("id", id);
    }
  }

  // 원래 있던 데이터가 그대로인지: 표마다 행 수가 시작 전과 같아야 합니다.
  console.log("\n[10] 뒷정리");
  const after = await countRows();
  const changed = TABLES.filter((table) => after[table] !== before[table]).map((table) => `${table} ${before[table]}→${after[table]}`);
  check("만든 계정과 데이터만 지워지고, 표마다 행 수가 시작 전과 같다", changed.length === 0, changed.join(", ") || TABLES.map((table) => `${table} ${after[table]}`).join(", "));

  console.log(`\n결과: ${passed}건 통과, ${failed}건 실패`);
  if (failed) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
