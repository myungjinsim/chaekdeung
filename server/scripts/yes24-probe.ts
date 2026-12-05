// 예스24 중계가 실제 응답으로 동작하는지 확인하는 개발용 명령입니다.
//   npm run yes24:probe -- "검색어"            검색 결과와 첫 책의 등록 값 출력
//   npm run yes24:probe -- --spines "검색어" …  검색된 책들의 책등 사진 유무 집계
import { loadBook, probeSpine, searchBooks } from "../src/services/yes24.service";

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--spines") {
    let total = 0;
    let withSpine = 0;
    for (const query of args.slice(1)) {
      const items = await searchBooks(query);
      let found = 0;
      for (const item of items) {
        const { hasSpine } = await probeSpine(item.goodsNo);
        if (hasSpine) found += 1;
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      total += items.length;
      withSpine += found;
      console.log(`${query}: ${found}/${items.length}권에 책등 사진`);
    }
    console.log(`합계: ${withSpine}/${total}권 (책등 사진 없음 ${(((total - withSpine) / total) * 100).toFixed(0)}%)`);
    return;
  }
  const items = await searchBooks(args[0] ?? "채식주의자");
  console.table(items.slice(0, 8).map(({ thumbnailUrl: _thumbnail, ...item }) => item));
  if (items[0]) console.log(await loadBook(items[0].goodsNo));
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
