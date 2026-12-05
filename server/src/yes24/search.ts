import HttpError from "../utils/httpError";
import TtlCache from "../utils/ttlCache";
import { authorText, dateText, text } from "./html";
import { MAX_HTML_BYTES, SEARCH_URL, fetchBytes, politely } from "./request";
import { spineUrl, thumbnailUrl } from "./spine";

// 예스24 책 검색: 검색어 하나를 받아 결과 목록을 읽습니다.
const SEARCH_LIMIT = 20;

export type Yes24SearchItem = {
  goodsNo: number;
  title: string;
  author: string;
  publisher: string;
  publishedOn: string;
  thumbnailUrl: string;
  // 책등 사진 주소. 책등 사진이 없는 책은 이 주소에서 대체 그림이 나오므로, 화면이 그림의 모양을 보고 가립니다.
  spineUrl: string;
};

export function searchQueryField(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "검색어를 입력하세요.");
  const query = value.replace(/\s+/g, " ").trim();
  if (query.length < 1 || query.length > 60)
    throw new HttpError(400, "검색어는 1~60자로 입력하세요.");
  return query;
}

// 검색 결과 HTML → 책 목록. 페이지 구조를 알아볼 수 없으면 오류를 던집니다.
export function parseSearchHtml(html: string): Yes24SearchItem[] {
  const listStart = html.indexOf('id="yesSchList"');
  if (listStart < 0) {
    // 결과가 없을 때는 목록 대신 안내 영역이 나옵니다.
    if (/class="noData\b/.test(html)) return [];
    throw new HttpError(
      502,
      "예스24 검색 결과를 읽지 못했습니다. 잠시 후 다시 시도하거나 검색어를 바꿔 보세요.",
    );
  }
  const items: Yes24SearchItem[] = [];
  const seen = new Set<number>();
  const blocks = html.slice(listStart).split(/<li\b(?=[^>]*\bdata-goods-no=")/);
  for (const block of blocks.slice(1)) {
    const goodsNo = Number(block.match(/data-goods-no="(\d{1,12})"/)?.[1]);
    const title = text(block.match(/<a[^>]*class="gd_name"[^>]*>([\s\S]*?)<\/a>/)?.[1]);
    if (!goodsNo || !title || seen.has(goodsNo)) continue;
    seen.add(goodsNo);
    const author = authorText(
      block.match(/class="authPub info_auth"[^>]*>([\s\S]*?)<span[^>]*class="authPub info_(?:pub|date)"/)?.[1],
    );
    const publisher = text(block.match(/class="authPub info_pub"[^>]*>([\s\S]*?)<\/span>/)?.[1]);
    const publishedOn = dateText(text(block.match(/class="authPub info_date"[^>]*>([\s\S]*?)<\/span>/)?.[1]));
    items.push({
      goodsNo,
      title: title.slice(0, 300),
      author,
      publisher: publisher.slice(0, 200),
      publishedOn,
      thumbnailUrl: thumbnailUrl(goodsNo),
      spineUrl: spineUrl(goodsNo),
    });
    if (items.length >= SEARCH_LIMIT) break;
  }
  if (!items.length)
    throw new HttpError(
      502,
      "예스24 검색 결과를 읽지 못했습니다. 잠시 후 다시 시도하거나 검색어를 바꿔 보세요.",
    );
  return items;
}

// 같은 검색어는 10분 동안 예스24에 다시 묻지 않습니다.
const searchCache = new TtlCache<Yes24SearchItem[]>(10 * 60_000, 300);
export async function searchBooks(rawQuery: unknown): Promise<Yes24SearchItem[]> {
  const query = searchQueryField(rawQuery);
  return searchCache.get(query.toLowerCase(), () =>
    politely(async () => {
      const url = `${SEARCH_URL}?${new URLSearchParams({ domain: "BOOK", query })}`;
      const { status, bytes } = await fetchBytes(url, MAX_HTML_BYTES);
      if (status !== 200)
        throw new HttpError(502, "예스24 검색이 응답하지 않습니다. 잠시 후 다시 시도해 주세요.");
      return parseSearchHtml(new TextDecoder("utf-8").decode(bytes));
    }),
  );
}
export const clearSearchCache = () => searchCache.clear();
