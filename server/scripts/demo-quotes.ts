import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getSupabase } from "../src/config/supabase";
import { MEMBERS, QUOTES } from "./demo-plan";

// 예시 문장(demo-plan.ts의 QUOTES)을 넣습니다. 이미 있는 문장은 다시 넣지 않으므로 여러 번 실행해도 됩니다.
//   npm run demo:seed   → 예시 회원을 만들 때 함께 넣습니다.
//   npm run demo:quotes → 예시 회원이 이미 있는 DB(배포한 DB 등)에 문장만 넣습니다. 예시 계정 말고는 건드리지 않습니다.
const seed: { queries: Record<string, number | null> } = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "supabase", "seed-books.json"), "utf8"),
);

export async function insertDemoQuotes() {
  const db = getSupabase();
  const must = <T>(result: { data: T; error: { message: string } | null }, what: string): T => {
    if (result.error) throw new Error(`${what}: ${result.error.message}`);
    return result.data;
  };
  // 예시 회원은 demo-plan.ts에 적힌 이메일로만 찾습니다(다른 회원은 건드리지 않습니다).
  const emailOf = new Map(MEMBERS.map((member) => [member.name, member.email]));
  const names = [...new Set(QUOTES.flatMap(([member, , , likedBy]) => [member, ...likedBy]))];
  const profiles =
    must(await db.from("profiles").select("id,email").in("email", names.map((name) => emailOf.get(name)!)), "예시 회원 찾기") ?? [];
  const idByEmail = new Map(profiles.map((profile) => [profile.email, profile.id]));
  const userId = (name: string) => idByEmail.get(emailOf.get(name) ?? "");

  let added = 0;
  let likes = 0;
  for (const [member, book, body, likedBy] of QUOTES) {
    const owner = userId(member);
    const goodsNo = book.startsWith("#") ? Number(book.slice(1)) : (seed.queries[book] ?? null);
    if (!owner || goodsNo === null) {
      console.warn(`  (건너뜀) ${member}의 문장: 회원이나 책('${book}')을 찾지 못함`);
      continue;
    }
    const found = must(await db.from("books").select("id").eq("yes24_goods_no", goodsNo).maybeSingle(), "책 찾기");
    if (!found) {
      console.warn(`  (건너뜀) ${member}의 문장: '${book}'이 책 목록에 없음(seed.sql을 먼저 실행)`);
      continue;
    }
    const bookId = Number(found.id);
    const existing = must(await db.from("quotes").select("id").eq("user_id", owner).eq("book_id", bookId).eq("body", body).maybeSingle(), "문장 확인");
    let quoteId = existing ? Number(existing.id) : null;
    if (quoteId === null) {
      // 책장에 꽂혀 있지 않으면 외래 키가 거절하므로 그 경우는 건너뜁니다.
      const inserted = await db.from("quotes").insert({ user_id: owner, book_id: bookId, body, page: null }).select("id").single();
      if (inserted.error) {
        console.warn(`  (건너뜀) ${member}의 문장: ${inserted.error.message}`);
        continue;
      }
      quoteId = Number(inserted.data.id);
      added += 1;
    }
    for (const liker of likedBy) {
      const likerId = userId(liker);
      if (!likerId) continue;
      const liked = await db.from("quote_likes").insert({ quote_id: quoteId, user_id: likerId });
      if (!liked.error) likes += 1;
      else if (!/duplicate|23505/i.test(`${liked.error.message}`)) console.warn(`  (건너뜀) ${liker}의 좋아요: ${liked.error.message}`);
    }
  }
  return { added, likes };
}

// 이 파일을 직접 실행했을 때만 넣습니다(seed-demo.ts가 가져다 쓸 때는 아무것도 하지 않음).
if (require.main === module) {
  insertDemoQuotes()
    .then(({ added, likes }) => console.log(`예시 문장 ${added}개, 좋아요 ${likes}개를 넣었습니다.`))
    .catch((error) => {
      console.error(error.message ?? error);
      process.exitCode = 1;
    });
}
