// 예스24 HTML에서 글자만 꺼내는 작은 도구들(검색 결과와 상세 페이지가 함께 씁니다).
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
export function text(html: string | undefined): string {
  if (!html) return "";
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/\s+/g, " ")
    .trim();
}
// "2022년 03월 28일" → "2022-03-28", "2022년 03월" → "2022-03"
export function dateText(value: string): string {
  const match = value.match(/(\d{4})년\s*(\d{1,2})월(?:\s*(\d{1,2})일)?/);
  if (!match) return "";
  const [, year, month, day] = match;
  return [year, month.padStart(2, "0"), ...(day ? [day.padStart(2, "0")] : [])].join("-");
}
// 저자 칸의 "정보 더 보기" 같은 펼침 영역은 잘라 냅니다.
export const authorText = (html: string | undefined) =>
  text(html?.split(/<span[^>]*class="moreAuth/i)[0])
    .replace(/\s+,/g, ",")
    .slice(0, 300);
