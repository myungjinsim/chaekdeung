// 예스24의 지금 베스트셀러 목록(종합과 분야별)에서 예시 책장에 쓸 책을 받아 고정하는 개발용 명령입니다.
//   npm run seed:bestsellers
// 1) 분야마다 베스트셀러 목록 두 쪽(48위까지)을 받아 supabase/bestsellers.json에 적어 둡니다(다음 실행 때 다시 받지 않음).
// 2) 순위대로, 단행본만 골라 서버의 꽂기 흐름과 같은 loadBook()으로 상품번호·쪽수·판형·책등 유무·대표색을 받습니다.
//    받은 책은 supabase/seed-books.json에 쌓여 다시 묻지 않습니다.
// 남의 책장은 실제 책등으로 보이므로 책등 사진이 있는 책을 먼저 고르고, 없는 책은 분야마다 두 권까지만 둡니다.
// 예스24에 부담을 주지 않도록 모든 요청 사이를 1.3초 이상 띄웁니다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadBook, slowDownYes24 } from "../src/yes24";
import { fetchBytes, MAX_HTML_BYTES, politely } from "../src/yes24/request";
import type { BookInsert } from "../src/types/database.types";

const LIST_URL = "https://www.yes24.com/product/category/bestseller";
// 분야 이름 → 예스24 분야 번호(국내도서 001 아래). 시·장르소설·고전문학은 소설/시/희곡(001001046)의 하위 분야입니다.
// (번호는 2026-12-06에 베스트셀러 화면의 제목으로 확인했습니다.)
const CATEGORIES: [name: string, number: string][] = [
  ["종합", "001"],
  ["소설", "001001046"],
  ["장르소설", "001001046011"],
  ["고전문학", "001001046013"],
  ["시", "001001046014"],
  ["에세이", "001001047"],
  ["인문", "001001019"],
  ["사회 정치", "001001022"],
  ["경제 경영", "001001025"],
  ["자기계발", "001001026"],
  ["자연과학", "001001002"],
  ["역사", "001001010"],
  ["예술", "001001007"],
  ["만화", "001001008"],
  ["청소년", "001001005"],
  ["여행", "001001009"],
  ["가정 살림", "001001001"],
];
const PAGES = 2; // 분야마다 받을 목록 쪽 수(한 쪽에 24권)
const PICK = Number(process.env.BESTSELLER_PICK ?? 15); // 분야마다 고를 책 수
// 분야마다 책등 사진이 없는 책은 이만큼까지만(만화는 책등 사진이 없는 책이 많아 조금 더 둡니다).
const MAX_SPINELESS: Record<string, number> = { 만화: 5 };
const DEFAULT_SPINELESS = 2;
const BOOK_KINDS = new Set(["[도서]", "[만화]"]); // 목록의 종류 표시 가운데 책인 것
const MAX_TRIES = 30; // 분야마다 상세를 받아 볼 최대 권수

// 여러 권 묶음, 책이 아닌 상품, 수험서·문제집·잡지·학습물은 고르지 않습니다(단행본만).
const NOT_A_SINGLE_BOOK =
  /세트|전\s?\d+권|박스|합본|큰글자|오디오|eBook|워크북|필사|굿즈|한정판|특장판|특별판|초회|트리플|더블|문제집|기출|모의고사|수능|자격증|N제|EBS|교과서|참고서|통합사회|통합과학|다이어리|캘린더|달력|일력|스티커|컬러링|종이접기|포스터|매거진|잡지|신문|배경지식|공략집|가계부|플래너|노트|스케줄러|단어장|한자|급수|TOEIC|토익|토플|여행영어|가이드북|대본집|시리즈$| \+ /i;
// 제목에는 드러나지 않지만 단행본이 아닌 상품(일력)
const NOT_BOOKS = new Set([95161627]);
// 한 권으로 보기 어려운 두께와 쪽수(여러 권을 묶어 파는 상품)
const MAX_THICKNESS_MM = 60;
const MAX_PAGES = 1200;
// --offline: 예스24를 부르지 않고, 받아 둔 목록(bestsellers.json)과 책 정보(seed-books.json)만으로 다시 고릅니다.
const OFFLINE = process.argv.includes("--offline");

type Listed = { rank: number; goodsNo: number; title: string; kind: string };
type File = {
  collectedAt: string;
  source: string;
  categories: Record<string, { number: string; listed: Listed[]; picked: number[] }>;
};
type SeedBooks = { queries: Record<string, number | null>; books: Record<string, BookInsert> };
const ROOT = path.join(__dirname, "..", "..", "supabase");
const LIST_FILE = path.join(ROOT, "bestsellers.json");
const SEED_FILE = path.join(ROOT, "seed-books.json");
const lists: File = existsSync(LIST_FILE)
  ? JSON.parse(readFileSync(LIST_FILE, "utf8"))
  : { collectedAt: new Date().toISOString().slice(0, 10), source: LIST_URL, categories: {} };
const seed: SeedBooks = JSON.parse(readFileSync(SEED_FILE, "utf8"));
const saveLists = () => writeFileSync(LIST_FILE, JSON.stringify(lists, null, 1) + "\n");
const saveSeed = () => writeFileSync(SEED_FILE, JSON.stringify(seed, null, 1) + "\n");

const decode = (text: string) =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
async function page(url: string) {
  const { status, bytes } = await politely(() => fetchBytes(url, MAX_HTML_BYTES));
  if (status !== 200) throw new Error(`예스24가 ${status}로 답했습니다: ${url}`);
  return Buffer.from(bytes).toString("utf8");
}
// 목록 한 쪽에서 책마다 순위·상품번호·제목·종류([도서] 등)를 읽습니다.
function parseList(html: string): Listed[] {
  const list = html.slice(html.indexOf('id="yesBestList"'));
  const items: Listed[] = [];
  for (const block of list.split(/<li[^>]*data-goods-no="/).slice(1)) {
    const goodsNo = Number(block.match(/^(\d+)"/)?.[1]);
    const title = block.match(/class="gd_name"[^>]*>([^<]+)</)?.[1];
    if (!goodsNo || !title) continue;
    items.push({
      rank: Number(block.match(/class="ico rank">(\d+)</)?.[1] ?? items.length + 1),
      goodsNo,
      title: decode(title),
      kind: decode(block.match(/class="gd_res">([^<]*)</)?.[1] ?? ""),
    });
  }
  return items;
}

async function main() {
  slowDownYes24(1300);
  // 1) 목록
  for (const [name, number] of CATEGORIES) {
    if (lists.categories[name]) continue;
    const listed: Listed[] = [];
    for (let pageNumber = 1; pageNumber <= PAGES; pageNumber++)
      listed.push(...parseList(await page(`${LIST_URL}?categoryNumber=${number}&pageNumber=${pageNumber}&pageSize=24`)));
    lists.categories[name] = { number, listed, picked: [] };
    saveLists();
    console.log(`목록 ${name}: ${listed.length}권`);
  }
  // 2) 책 정보: 순위대로, 다른 분야에서 이미 고른 책은 건너뛰어 분야마다 새 책을 채웁니다.
  const taken = new Set<number>();
  let fetched = 0;
  for (const [name] of CATEGORIES) {
    const category = lists.categories[name];
    if (!category) continue;
    const picked: number[] = [];
    let spineless = 0;
    let tries = 0;
    for (const item of category.listed) {
      if (picked.length >= PICK || tries >= MAX_TRIES) break;
      if (taken.has(item.goodsNo) || !BOOK_KINDS.has(item.kind) || NOT_A_SINGLE_BOOK.test(item.title) || NOT_BOOKS.has(item.goodsNo)) continue;
      let book = seed.books[String(item.goodsNo)];
      if (!book) {
        if (OFFLINE) continue;
        tries += 1;
        try {
          book = await loadBook(item.goodsNo);
        } catch (error) {
          console.warn(`  ✘ ${name} ${item.rank}위 ${item.title}: ${(error as Error).message}`);
          continue;
        }
        seed.books[String(item.goodsNo)] = book;
        saveSeed();
        fetched += 1;
      }
      // 쪽수나 판형을 알 수 없는 상품, 얇은 소책자는 책장에 세우지 않습니다.
      if (!book.page_count || book.page_count < 64 || book.page_count > MAX_PAGES || !book.height_mm || NOT_A_SINGLE_BOOK.test(book.title)) continue;
      // 두께를 알 수 없거나 지나치게 두꺼우면 여러 권 묶음으로 봅니다.
      if (!book.thickness_mm || book.thickness_mm > MAX_THICKNESS_MM) continue;
      if (!book.has_spine) {
        if (spineless >= (MAX_SPINELESS[name] ?? DEFAULT_SPINELESS)) continue;
        spineless += 1;
      }
      picked.push(item.goodsNo);
      taken.add(item.goodsNo);
    }
    category.picked = picked;
    saveLists();
    console.log(`고름 ${name}: ${picked.length}권 (책등 사진 없음 ${spineless}권)`);
  }
  const all = [...taken].map((goodsNo) => seed.books[String(goodsNo)]);
  console.log(`\n모두 ${all.length}권 (책등 사진 있음 ${all.filter((book) => book.has_spine).length}권). 이번에 새로 받은 책 ${fetched}권.`);
}
main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
