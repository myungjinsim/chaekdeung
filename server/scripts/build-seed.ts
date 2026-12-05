// supabase/seed.sql(공용 책 목록 시드)을 예스24의 실제 응답으로 다시 만드는 개발용 명령입니다.
//   npm run seed:build
// 아래 검색어마다 첫 번째 결과를 가져오고, 책등 사진이 없는 책 몇 권(상품번호 지정)을 더합니다.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { loadBook, searchBooks } from "../src/services/yes24.service";
import type { BookInsert } from "../src/types/database.types";

const QUERIES = [
  "소년이 온다", "작별하지 않는다", "채식주의자 한강", "모순 양귀자", "불편한 편의점",
  "아몬드 손원평", "데미안 민음사", "코스모스 칼 세이건", "사피엔스", "어린 왕자 열린책들", "이처럼 사소한 것들",
  "구의 증명", "스토너", "싯다르타 민음사", "1984 민음사", "달러구트 꿈 백화점", "급류 정대건",
  "총 균 쇠", "이기적 유전자", "참을 수 없는 존재의 가벼움", "노르웨이의 숲", "호밀밭의 파수꾼", "변신 카프카 민음사",
  "밝은 밤 최은영", "쇼코의 미소", "지구 끝의 온실", "우리가 빛의 속도로 갈 수 없다면", "천 개의 파랑", "피프티 피플",
  "여행의 이유 김영하", "아무튼, 술", "숨결이 바람 될 때", "침묵의 봄", "자기만의 방 민음사",
];
// 책등 사진이 없던 책(2026-12 확인). 책등 사진 제보 흐름을 시연하는 데 씁니다.
const WITHOUT_SPINE = [136354860, 66987540, 104208239, 109343921, 129105612, 123664861];

const text = (value: string) => `'${value.replace(/'/g, "''")}'`;
const num = (value: number | null | undefined) => (value === null || value === undefined ? "null" : String(value));

async function main() {
  const books = new Map<number, BookInsert>();
  for (const query of QUERIES) {
    try {
      const first = (await searchBooks(query))[0];
      if (!first) throw new Error("검색 결과 없음");
      if (!books.has(first.goodsNo)) books.set(first.goodsNo, await loadBook(first.goodsNo));
      console.log(`✔ ${query} → ${books.get(first.goodsNo)!.title}`);
    } catch (error) {
      console.warn(`✘ ${query}: ${(error as Error).message}`);
    }
  }
  let withoutSpine = 0;
  for (const goodsNo of WITHOUT_SPINE) {
    if (withoutSpine >= 4) break;
    try {
      const book = await loadBook(goodsNo);
      if (book.has_spine || /세트/.test(book.title)) continue;
      books.set(goodsNo, book);
      withoutSpine += 1;
      console.log(`✔ (책등 사진 없음) ${book.title}`);
    } catch (error) {
      console.warn(`✘ ${goodsNo}: ${(error as Error).message}`);
    }
  }
  const rows = [...books.values()].map(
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
  const spineless = [...books.values()].filter((book) => !book.has_spine).length;
  const sql = `-- 공용 책 목록 시드입니다. schema.sql을 실행한 뒤 실행합니다.
-- 예스24의 실제 응답으로 만든 값입니다(npm run seed:build로 다시 만들 수 있음).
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
`;
  const target = path.join(__dirname, "..", "..", "supabase", "seed.sql");
  writeFileSync(target, sql);
  console.log(`\n${target} 에 ${rows.length}권을 썼습니다. (책등 사진 없음 ${spineless}권)`);
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
