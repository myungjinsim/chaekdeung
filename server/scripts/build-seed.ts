// 예시 책장에 쓸 책 정보를 예스24에서 받아 고정하는 개발용 명령입니다.
//   npm run seed:build
// demo-plan.ts의 책마다(상품번호 "#…"는 그 책 그대로, 검색어는 책등 사진이 있는 판본을 우선해 한 권을 골라) 서버의 꽂기 흐름과 같은
// loadBook()으로 상품번호·쪽수·판형·책등 유무·대표색을 받습니다.
// 결과는 supabase/seed-books.json에 쌓여 다음 실행 때 다시 묻지 않고, supabase/seed.sql(책 목록)도 여기서 만듭니다.
// 예스24에 부담을 주지 않도록 모든 요청 사이를 1.1초 이상 띄웁니다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  loadBook,
  probeSpine,
  searchBooks,
  slowDownYes24,
  type Yes24SearchItem,
} from "../src/yes24";
import type { BookInsert } from "../src/types/database.types";
import { MEMBERS, queryOf } from "./demo-plan";

type SeedBooks = {
  queries: Record<string, number | null>;
  books: Record<string, BookInsert>;
};
const ROOT = path.join(__dirname, "..", "..", "supabase");
const FILE = path.join(ROOT, "seed-books.json");
const seed: SeedBooks = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, "utf8"))
  : { queries: {}, books: {} };
const save = () => writeFileSync(FILE, JSON.stringify(seed, null, 1) + "\n");

// 여러 권 묶음이나 책이 아닌 판은 고르지 않습니다.
const NOT_A_SINGLE_BOOK =
  /세트|전\s?\d+권|박스|합본|큰글자|오디오|eBook|워크북|필사| \+ /i;
const baseTitle = (title: string) =>
  title
    .replace(/\s*[(:\[].*$/, "")
    .replace(/\s+/g, " ")
    .trim();
const firstAuthor = (author: string) =>
  author
    .split(/[,/]/)[0]
    .replace(/\s*(저|글|지음|글그림)$/, "")
    .trim();

// 검색 결과에서 한 권 고르기: 맨 위 결과를 기준으로, 같은 책의 다른 판본 가운데 책등 사진이 있는 것을 먼저 고릅니다.
async function choose(results: Yes24SearchItem[]): Promise<number | null> {
  const singles = results.filter((item) => !NOT_A_SINGLE_BOOK.test(item.title));
  const first = singles[0];
  if (!first) return null;
  const sameBook = singles
    .filter(
      (item) =>
        baseTitle(item.title) === baseTitle(first.title) &&
        firstAuthor(item.author) === firstAuthor(first.author),
    )
    .slice(0, 3);
  for (const item of sameBook) {
    const known = seed.books[String(item.goodsNo)];
    if (known ? known.has_spine : (await probeSpine(item.goodsNo)).hasSpine)
      return item.goodsNo;
  }
  return first.goodsNo;
}

const text = (value: string) => `'${value.replace(/'/g, "''")}'`;
const num = (value: number | null | undefined) =>
  value === null || value === undefined ? "null" : String(value);

function writeSql(goodsNos: number[]) {
  const books = goodsNos.map((goodsNo) => seed.books[String(goodsNo)]);
  const rows = books.map(
    (book) =>
      `(${[
        num(book.yes24_goods_no),
        text(book.title),
        text(book.author ?? ""),
        text(book.publisher ?? ""),
        text(book.published_on ?? ""),
        num(book.page_count),
        num(book.width_mm),
        num(book.height_mm),
        num(book.thickness_mm),
        text(book.cover_url ?? ""),
        text(book.spine_url ?? ""),
        String(Boolean(book.has_spine)),
        num(book.spine_width_px),
        num(book.spine_height_px),
        text(book.color ?? "#8a8f98"),
      ].join(", ")})`,
  );
  const spineless = books.filter((book) => !book.has_spine).length;
  writeFileSync(
    path.join(ROOT, "seed.sql"),
    `-- 공용 책 목록 시드입니다. schema.sql을 실행한 뒤 실행합니다.
-- 예스24의 실제 응답으로 만든 값입니다(server에서 npm run seed:build, 원본은 seed-books.json).
-- ${rows.length}권 가운데 ${spineless}권은 예스24에 책등 사진이 없는 책입니다.
-- 이미 있는 책(같은 상품번호)은 건너뛰므로 여러 번 실행해도 안전합니다.
-- 예시 회원과 그들의 책장·감상평은 SQL이 아니라 서버의 npm run demo:seed 명령으로 만듭니다
-- (회원 계정은 Supabase Auth를 거쳐 만들어야 하기 때문입니다).
begin;
insert into public.books(yes24_goods_no, title, author, publisher, published_on, page_count, width_mm, height_mm,
  thickness_mm, cover_url, spine_url, has_spine, spine_width_px, spine_height_px, color) values
${rows.join(",\n")}
on conflict (yes24_goods_no) do nothing;
commit;
`,
  );
  console.log(
    `\nseed.sql 에 ${rows.length}권을 썼습니다. (책등 사진 없음 ${spineless}권)`,
  );
}

async function main() {
  slowDownYes24(1100);
  const entries = [
    ...new Set(MEMBERS.flatMap((member) => member.books.map(queryOf))),
  ];
  let fetched = 0;
  for (const entry of entries) {
    try {
      let goodsNo: number | null;
      if (entry.startsWith("#")) goodsNo = Number(entry.slice(1));
      else if (entry in seed.queries) goodsNo = seed.queries[entry];
      else {
        goodsNo = await choose(await searchBooks(entry));
        seed.queries[entry] = goodsNo;
        save();
      }
      if (goodsNo === null) {
        console.warn(`✘ ${entry}: 검색 결과 없음`);
        continue;
      }
      if (!seed.books[String(goodsNo)]) {
        seed.books[String(goodsNo)] = await loadBook(goodsNo);
        save();
        fetched += 1;
        const book = seed.books[String(goodsNo)];
        console.log(
          `✔ ${entry} → ${book.title} | ${book.author} | ${book.publisher} | 책등 ${book.has_spine ? "있음" : "없음"}`,
        );
      }
    } catch (error) {
      console.warn(`✘ ${entry}: ${(error as Error).message}`);
    }
  }
  const used = entries
    .map((entry) =>
      entry.startsWith("#") ? Number(entry.slice(1)) : seed.queries[entry],
    )
    .filter(
      (goodsNo): goodsNo is number =>
        typeof goodsNo === "number" && Boolean(seed.books[String(goodsNo)]),
    );
  // 설계도에서 빠진 검색어와 책은 파일에서도 지웁니다.
  for (const query of Object.keys(seed.queries))
    if (!entries.includes(query)) delete seed.queries[query];
  for (const goodsNo of Object.keys(seed.books))
    if (!used.includes(Number(goodsNo))) delete seed.books[goodsNo];
  save();
  writeSql([...new Set(used)]);
  console.log(`이번에 새로 받은 책 ${fetched}권, 검색어 ${entries.length}개.`);
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
