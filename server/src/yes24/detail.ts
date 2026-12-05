import HttpError from "../utils/httpError";
import { authorText, dateText, text } from "./html";
import { GOODS_URL, MAX_HTML_BYTES, fetchBytes, politely } from "./request";

// 예스24 상품 상세: 상품번호 하나로 제목·저자·쪽수·판형을 읽습니다.
export type Yes24Detail = {
  title: string;
  author: string;
  publisher: string;
  publishedOn: string;
  pageCount: number | null;
  widthMm: number | null;
  heightMm: number | null;
  thicknessMm: number | null;
};

// 상품 상세 HTML → 책 정보. 책 페이지가 아니면 null.
export function parseDetailHtml(html: string): Yes24Detail | null {
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? "";
  const title =
    text(html.match(/<h2 class="gd_name">([\s\S]*?)<\/h2>/)?.[1]) ||
    text(ld.match(/"name"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\"/g, '"'));
  if (!title) return null;
  const spec = text(html.match(/쪽수,\s*무게,\s*크기<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/)?.[1]);
  // 책이 아닌 상품(음반·문구 등)은 받지 않습니다.
  if (!/"@type"\s*:\s*\[?[^\]\n]*"Book"/.test(ld) && !spec) return null;
  const pages = Number(spec.match(/([\d,]+)\s*쪽/)?.[1]?.replace(/,/g, "")) ||
    Number(ld.match(/"numberOfPages"\s*:\s*(\d+)/)?.[1]) || null;
  const size = spec.match(/(\d+)\s*\*\s*(\d+)(?:\s*\*\s*(\d+))?\s*mm/i);
  const inRange = (value: number | null, max: number) =>
    value && Number.isInteger(value) && value >= 1 && value <= max ? value : null;
  return {
    title: title.slice(0, 300),
    author: authorText(html.match(/<span class="gd_auth"[^>]*>([\s\S]*?)<\/span>\s*(?:<em class="divi">|<span class="gd_pub")/)?.[1]),
    publisher: text(html.match(/<span class="gd_pub">([\s\S]*?)<\/span>/)?.[1]).slice(0, 200),
    publishedOn:
      dateText(text(html.match(/<span class="gd_date">([\s\S]*?)<\/span>/)?.[1])) ||
      (ld.match(/"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)?.[1] ?? ""),
    pageCount: inRange(pages, 20000),
    widthMm: inRange(size ? Number(size[1]) : null, 2000),
    heightMm: inRange(size ? Number(size[2]) : null, 2000),
    thicknessMm: inRange(size?.[3] ? Number(size[3]) : null, 1000),
  };
}

export async function fetchBookDetail(goodsNo: number): Promise<Yes24Detail> {
  const { status, bytes } = await politely(() => fetchBytes(`${GOODS_URL}/${goodsNo}`, MAX_HTML_BYTES));
  // 없는 상품번호는 안내 페이지로 넘깁니다(302).
  if (status >= 300 && status < 500) throw new HttpError(404, "예스24에서 이 책을 찾지 못했습니다.");
  if (status !== 200) throw new HttpError(502, "예스24가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.");
  const detail = parseDetailHtml(new TextDecoder("utf-8").decode(bytes));
  if (!detail) throw new HttpError(404, "예스24에서 이 책을 찾지 못했습니다.");
  return detail;
}
