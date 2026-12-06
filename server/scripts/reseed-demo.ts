import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getSupabase } from "../src/config/supabase";
import { getSpineStorage } from "../src/services/storage.service";
import type { BookInsert } from "../src/types/database.types";
import { MEMBERS, QUOTES, RECOMMENDATIONS, SPINE_SUBMISSIONS, queryOf } from "./demo-plan";
import { fillDemoData } from "./seed-demo";

// 이미 예시 회원이 있는 DB(배포한 DB 등)에서, 예시 계정의 내용만 지금의 설계도(demo-plan.ts)로 새로 넣습니다.
//   npm run demo:reseed              무엇이 바뀔지만 보여 줍니다(아무것도 바꾸지 않음).
//   npm run demo:reseed -- --apply   실제로 바꿉니다.
//
// 바꾸는 것: 예시 계정(demo-plan.ts에 적힌 이메일)의 책장·감상평·좋아요·팔로우·추천·대기 중 책등 제보·문장,
//            그리고 아무도 쓰지 않게 된 옛 책(books).
// 건드리지 않는 것: 예시 계정의 로그인 정보·닉네임·역할, 예시 계정이 아닌 회원의 계정과 그 회원의 책장·감상평·문장·
//            팔로우·추천·제보, 그 회원이 꽂은 책, 제보 승인으로 책등이 바뀐 책.
// 여러 번 실행해도 같은 결과가 됩니다. 실행 전후의 행 수와 "예시 계정이 아닌 회원의 데이터가 그대로인지"를 출력합니다.
const APPLY = process.argv.includes("--apply");
const TABLES = [
  "profiles",
  "books",
  "shelf_items",
  "reviews",
  "review_likes",
  "quotes",
  "quote_likes",
  "shelf_follows",
  "recommendations",
  "spine_submissions",
] as const;
const seed: { queries: Record<string, number | null>; books: Record<string, BookInsert> } = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "supabase", "seed-books.json"), "utf8"),
);
const goodsNoOf = (book: string) => (book.startsWith("#") ? Number(book.slice(1)) : (seed.queries[book] ?? null));
const chunk = <T>(list: T[], size = 100) => Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

async function main() {
  const db = getSupabase();
  const must = <T>(result: { data: T; error: { message: string } | null }, what: string): T => {
    if (result.error) throw new Error(`${what}: ${result.error.message}`);
    return result.data;
  };
  const rowsOf = async (table: (typeof TABLES)[number], order: string) =>
    (must(await db.from(table).select("*").order(order).limit(10000), `${table} 읽기`) ?? []) as Record<string, unknown>[];
  const counts = async () => {
    const result: Record<string, number> = {};
    for (const table of TABLES) {
      const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
      if (error) throw new Error(`${table} 행 수: ${error.message}`);
      result[table] = count ?? 0;
    }
    return result;
  };

  // ── 예시 계정과 그 밖의 회원을 가릅니다 ─────────────────────────────────────
  const profiles = must(await db.from("profiles").select("id,email,name,user_type,is_active").limit(10000), "회원 읽기") ?? [];
  const byEmail = new Map(profiles.map((profile) => [profile.email, profile]));
  const missing = MEMBERS.filter((member) => !byEmail.has(member.email));
  if (missing.length)
    throw new Error(`예시 계정이 없습니다(${missing.map((member) => member.name).join(", ")}). 처음이라면 npm run demo:seed를 실행하세요.`);
  const userId = new Map(MEMBERS.map((member) => [member.name, byEmail.get(member.email)!.id]));
  const demoIds = [...userId.values()];
  const demo = new Set(demoIds);
  const others = profiles.filter((profile) => !demo.has(profile.id));

  // ── 예시 계정이 아닌 회원의 데이터 지문 ─────────────────────────────────────
  // 그 회원들의 계정, 책장, 감상평, 문장, 팔로우, 추천, 제보, (예시 계정이 아닌 회원의 글에 누른) 좋아요, 그리고 꽂은 책.
  // 예시 감상평·문장에 누른 좋아요는 그 글이 새로 써지면서 함께 사라지므로 지문에서 빼고 따로 셉니다.
  const fingerprint = async () => {
    const [shelf, reviews, quotes, reviewLikes, quoteLikes, follows, recommendations, submissions, books] = [
      await rowsOf("shelf_items", "id"),
      await rowsOf("reviews", "id"),
      await rowsOf("quotes", "id"),
      await rowsOf("review_likes", "review_id"),
      await rowsOf("quote_likes", "quote_id"),
      await rowsOf("shelf_follows", "id"),
      await rowsOf("recommendations", "id"),
      await rowsOf("spine_submissions", "id"),
      await rowsOf("books", "id"),
    ];
    const real = (id: unknown) => typeof id === "string" && !demo.has(id);
    const realReviews = new Set(reviews.filter((row) => real(row.user_id)).map((row) => row.id));
    const realQuotes = new Set(quotes.filter((row) => real(row.user_id)).map((row) => row.id));
    const kept = {
      profiles: others,
      shelf_items: shelf.filter((row) => real(row.user_id)),
      reviews: reviews.filter((row) => real(row.user_id)),
      quotes: quotes.filter((row) => real(row.user_id)),
      review_likes: reviewLikes.filter((row) => real(row.user_id) && realReviews.has(row.review_id)),
      quote_likes: quoteLikes.filter((row) => real(row.user_id) && realQuotes.has(row.quote_id)),
      shelf_follows: follows.filter((row) => real(row.follower_id)),
      recommendations: recommendations.filter((row) => real(row.recommender_id) || real(row.owner_id)),
      spine_submissions: submissions.filter((row) => real(row.submitter_id)),
    };
    const bookIds = new Set<unknown>([
      ...kept.shelf_items.map((row) => row.book_id),
      ...kept.recommendations.map((row) => row.book_id),
      ...kept.spine_submissions.map((row) => row.book_id),
    ]);
    const keptBooks = books.filter((row) => bookIds.has(row.id));
    const likesOnDemo =
      reviewLikes.filter((row) => real(row.user_id) && !realReviews.has(row.review_id)).length +
      quoteLikes.filter((row) => real(row.user_id) && !realQuotes.has(row.quote_id)).length;
    return {
      hash: createHash("sha256").update(JSON.stringify({ ...kept, books: keptBooks })).digest("hex").slice(0, 16),
      summary: `회원 ${others.length}명 · 책장 ${kept.shelf_items.length}권 · 감상평 ${kept.reviews.length}편 · 문장 ${kept.quotes.length}개 · 팔로우 ${kept.shelf_follows.length}건 · 추천 ${kept.recommendations.length}건 · 제보 ${kept.spine_submissions.length}건 · 꽂은 책 ${keptBooks.length}종`,
      likesOnDemo,
    };
  };

  const before = await counts();
  const realBefore = await fingerprint();
  console.log(`예시 계정 ${demoIds.length}개, 그 밖의 회원 ${others.length}명${others.length ? ` (${others.map((profile) => profile.name).join(", ")})` : ""}`);
  console.log(`예시 계정이 아닌 회원의 데이터: ${realBefore.summary} · 지문 ${realBefore.hash}`);
  if (realBefore.likesOnDemo)
    console.log(`  (그 회원들이 예시 감상평·문장에 누른 좋아요 ${realBefore.likesOnDemo}개는 그 글이 새로 써지면서 함께 사라집니다.)`);

  // ── 새 설계도에 쓰이는 책 ───────────────────────────────────────────────────
  const wanted = new Set<number>();
  for (const book of [
    ...MEMBERS.flatMap((member) => member.books.map(queryOf)),
    ...RECOMMENDATIONS.map(([, , book]) => book),
    ...SPINE_SUBMISSIONS.map(([, book]) => book),
    ...QUOTES.map(([, book]) => book),
  ]) {
    const goodsNo = goodsNoOf(book);
    if (goodsNo === null || !seed.books[String(goodsNo)]) throw new Error(`설계도의 책 '${book}'이 seed-books.json에 없습니다. 먼저 npm run seed:build를 실행하세요.`);
    wanted.add(goodsNo);
  }
  const books = must(await db.from("books").select("id,yes24_goods_no,spine_url,spine_submitted_by").limit(10000), "책 읽기") ?? [];
  const have = new Set(books.map((book) => Number(book.yes24_goods_no)));
  const toInsert = [...wanted].filter((goodsNo) => !have.has(goodsNo));

  // ── 지울 것 세기(예시 계정끼리의 것만) ──────────────────────────────────────
  const demoShelf = must(await db.from("shelf_items").select("id,book_id").in("user_id", demoIds).limit(10000), "예시 책장 읽기") ?? [];
  const allRecommendations = must(await db.from("recommendations").select("id,recommender_id,owner_id").limit(10000), "추천 읽기") ?? [];
  const demoRecommendations = allRecommendations.filter((row) => demo.has(row.recommender_id) && demo.has(row.owner_id));
  const allFollows = must(await db.from("shelf_follows").select("id,follower_id,owner_id").limit(10000), "팔로우 읽기") ?? [];
  const demoFollows = allFollows.filter((row) => demo.has(row.follower_id) && demo.has(row.owner_id));
  const demoSubmissions =
    must(await db.from("spine_submissions").select("id,image_path,status").in("submitter_id", demoIds).neq("status", "approved").limit(10000), "제보 읽기") ?? [];
  console.log(
    `지울 것: 예시 책장 ${demoShelf.length}권(그 책의 감상평·문장·좋아요 포함), 예시 계정끼리의 팔로우 ${demoFollows.length}건·추천 ${demoRecommendations.length}건, 승인되지 않은 예시 제보 ${demoSubmissions.length}건`,
  );
  console.log(`넣을 책 ${toInsert.length}권(설계도의 책 ${wanted.size}권 가운데 DB에 없는 것)`);
  if (!APPLY) {
    console.log("\n아무것도 바꾸지 않았습니다. 실제로 바꾸려면 끝에 -- --apply 를 붙여 다시 실행하세요.");
    return;
  }

  // ── 1) 예시 계정의 내용 지우기 ──────────────────────────────────────────────
  const storage = getSpineStorage();
  for (const row of demoSubmissions) await storage.removePending(row.image_path).catch(() => undefined);
  for (const ids of chunk(demoSubmissions.map((row) => row.id))) must(await db.from("spine_submissions").delete().in("id", ids), "예시 제보 지우기");
  // 책장을 지우면 그 책의 감상평·문장과 거기에 달린 좋아요가 함께 지워집니다(외래 키).
  for (const ids of chunk(demoShelf.map((row) => row.id))) must(await db.from("shelf_items").delete().in("id", ids), "예시 책장 지우기");
  for (const ids of chunk(demoRecommendations.map((row) => row.id))) must(await db.from("recommendations").delete().in("id", ids), "예시 추천 지우기");
  for (const ids of chunk(demoFollows.map((row) => row.id))) must(await db.from("shelf_follows").delete().in("id", ids), "예시 팔로우 지우기");

  // ── 2) 책: 새 책을 넣고, 아무도 쓰지 않는 옛 책을 지웁니다 ─────────────────────
  for (const rows of chunk(toInsert.map((goodsNo) => seed.books[String(goodsNo)])))
    must(await db.from("books").upsert(rows, { onConflict: "yes24_goods_no", ignoreDuplicates: true }), "새 책 넣기");
  const used = new Set<number>();
  for (const table of ["shelf_items", "recommendations", "spine_submissions"] as const)
    for (const row of must(await db.from(table).select("book_id").limit(10000), `${table}의 책 읽기`) ?? []) used.add(Number(row.book_id));
  const stale = books.filter(
    (book) =>
      !wanted.has(Number(book.yes24_goods_no)) &&
      !used.has(Number(book.id)) &&
      // 제보 승인으로 책등이 바뀐 책은 남깁니다.
      book.spine_submitted_by === null &&
      (book.spine_url === "" || book.spine_url.startsWith("https://image.yes24.com/")),
  );
  for (const ids of chunk(stale.map((book) => Number(book.id)))) must(await db.from("books").delete().in("id", ids), "옛 책 지우기");
  console.log(`\n책: 새로 넣음 ${toInsert.length}권, 아무도 쓰지 않는 옛 책 지움 ${stale.length}권`);

  // ── 3) 예시 계정의 내용 새로 넣기 ───────────────────────────────────────────
  await fillDemoData(userId);

  // ── 결과 ────────────────────────────────────────────────────────────────────
  const after = await counts();
  const realAfter = await fingerprint();
  console.log("\n표마다 행 수(전 → 후)");
  for (const table of TABLES) console.log(`  ${table.padEnd(18)} ${String(before[table]).padStart(5)} → ${String(after[table]).padStart(5)}`);
  const same = realAfter.hash === realBefore.hash;
  console.log(`\n예시 계정이 아닌 회원의 데이터: ${realAfter.summary} · 지문 ${realAfter.hash}`);
  console.log(same ? "→ 실행 전과 같습니다(그대로)." : `→ 실행 전(${realBefore.hash})과 다릅니다. 확인이 필요합니다.`);
  if (!same) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
