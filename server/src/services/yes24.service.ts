import { decode } from "jpeg-js";
import type { BookInsert } from "../types/database.types";
import { dominantColor, fallbackColor, spineColor } from "../utils/color";
import HttpError from "../utils/httpError";
import { jpegSize } from "../utils/jpeg";
import TtlCache from "../utils/ttlCache";

// ---------------------------------------------------------------------------
// 예스24 중계.
// 화면은 예스24를 직접 부르지 않고 이 서비스만 거칩니다.
// 받는 입력은 "검색어"와 "상품번호(숫자)" 둘뿐이고, 요청하는 주소는 아래 상수로 고정되어 있습니다.
// 그래서 이 서버를 이용해 임의의 주소(내부망 등)로 요청을 보내게 만들 수 없습니다.
// ---------------------------------------------------------------------------
const SEARCH_URL = "https://www.yes24.com/Product/Search";
const GOODS_URL = "https://www.yes24.com/product/goods";
const IMAGE_URL = "https://image.yes24.com/goods";
const REQUEST_HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; chaekdeung/1.0; university course project)",
  "Accept-Language": "ko-KR,ko;q=0.9",
  // 이 쿠키가 없으면 예스24가 검색 주소를 첫 화면으로 돌려보냅니다(2026-12 확인).
  Cookie: "yes24_glbola_redirect=validationcheck=true|nation_id=south",
};
const TIMEOUT_MS = 7000;
const MAX_HTML_BYTES = 3_000_000;
const MAX_IMAGE_BYTES = 1_500_000;
const MIN_GAP_MS = 350;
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

export const coverUrl = (goodsNo: number) => `${IMAGE_URL}/${goodsNo}/XL`;
export const thumbnailUrl = (goodsNo: number) => `${IMAGE_URL}/${goodsNo}/L`;
export const spineUrl = (goodsNo: number) => `${IMAGE_URL}/${goodsNo}/SIDE/XL`;

// 상품번호는 숫자만 받습니다. 주소 조각이나 다른 문자가 섞이면 거절합니다.
export function goodsNoField(value: unknown): number {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !/^[1-9]\d{0,11}$/.test(text))
    throw new HttpError(400, "예스24 상품번호가 올바르지 않습니다.");
  return Number(text);
}

export function searchQueryField(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "검색어를 입력하세요.");
  const query = value.replace(/\s+/g, " ").trim();
  if (query.length < 1 || query.length > 60)
    throw new HttpError(400, "검색어는 1~60자로 입력하세요.");
  return query;
}

// 예스24 페이지 요청은 한 번에 하나씩, 최소 간격을 두고 보냅니다.
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;
let gapMs = MIN_GAP_MS;
let paceImages = false;
// 시드를 만들 때처럼 한꺼번에 많이 받을 때는 이미지 요청까지 포함해 간격을 넓힙니다.
export function slowDownYes24(ms: number) {
  gapMs = Math.max(ms, MIN_GAP_MS);
  paceImages = true;
}
function politely<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequestAt + gapMs - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await task();
    } finally {
      lastRequestAt = Date.now();
    }
  });
  queue = run.catch(() => undefined);
  return run;
}

async function fetchBytes(url: string, maxBytes: number) {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: REQUEST_HEADERS,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(502, "예스24에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes)
    throw new HttpError(502, "예스24 응답이 너무 큽니다.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > maxBytes) throw new HttpError(502, "예스24 응답이 너무 큽니다.");
  return { status: response.status, headers: response.headers, bytes };
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
function text(html: string | undefined): string {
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
function dateText(value: string): string {
  const match = value.match(/(\d{4})년\s*(\d{1,2})월(?:\s*(\d{1,2})일)?/);
  if (!match) return "";
  const [, year, month, day] = match;
  return [year, month.padStart(2, "0"), ...(day ? [day.padStart(2, "0")] : [])].join("-");
}
// 저자 칸의 "정보 더 보기" 같은 펼침 영역은 잘라 냅니다.
const authorText = (html: string | undefined) =>
  text(html?.split(/<span[^>]*class="moreAuth/i)[0])
    .replace(/\s+,/g, ",")
    .slice(0, 300);

// 검색 결과 HTML → 책 목록. 페이지 구조를 알아볼 수 없으면 오류를 던집니다.
export function parseSearchHtml(html: string): Yes24SearchItem[] {
  const listStart = html.indexOf('id="yesSchList"');
  if (listStart < 0) {
    // 결과가 없을 때는 목록 대신 안내 영역이 나옵니다.
    if (/class="noData\b/.test(html)) return [];
    throw new HttpError(
      502,
      "예스24 검색 결과를 읽지 못했습니다. 잠시 후 다시 시도하거나 '책 등록 요청'을 이용해 주세요.",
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
      "예스24 검색 결과를 읽지 못했습니다. 잠시 후 다시 시도하거나 '책 등록 요청'을 이용해 주세요.",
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

type ImageProbe = { real: boolean; width: number; height: number; bytes: Uint8Array };
// 예스24는 이미지가 없어도 200과 함께 회색 대체 그림("Noimg")을 줍니다. 그래서 상태 코드만으로는 알 수 없습니다.
async function probeImage(url: string): Promise<ImageProbe | null> {
  try {
    const fetchImage = () => fetchBytes(url, MAX_IMAGE_BYTES);
    const { status, headers, bytes } = await (paceImages ? politely(fetchImage) : fetchImage());
    const size = jpegSize(bytes);
    if (status !== 200 || !size) return null;
    const placeholder = /noimg/i.test(headers.get("etag") ?? "");
    return { real: !placeholder, ...size, bytes };
  } catch {
    return null;
  }
}

// 책등 사진 판별: 대체 그림이 아니고, 책등답게 세로로 긴(세로가 가로의 2.5배 이상) JPEG여야 합니다.
// (대체 그림은 420×600 회색, 실제 책등은 26~130×1200 정도였습니다.)
export async function probeSpine(goodsNo: number) {
  const image = await probeImage(spineUrl(goodsNo));
  const hasSpine = Boolean(image?.real && image.height / image.width >= 2.5);
  return { hasSpine, image: hasSpine ? image! : null };
}

function colorOf(image: ImageProbe | null, pick: typeof dominantColor): string | null {
  if (!image?.real) return null;
  try {
    const decoded = decode(image.bytes, {
      useTArray: true,
      formatAsRGBA: true,
      maxResolutionInMP: 6,
      maxMemoryUsageInMB: 96,
    });
    return pick(decoded.data, decoded.width, decoded.height);
  } catch {
    return null;
  }
}

// 상품번호 하나로 books 표에 넣을 값을 모두 만듭니다. 제목·저자·이미지 주소는 화면이 보낸 값을 쓰지 않습니다.
export async function loadBook(goodsNo: number): Promise<BookInsert> {
  const detail = await fetchBookDetail(goodsNo);
  const spine = await probeSpine(goodsNo);
  // 책등 사진이 있으면 그 바탕색을 그대로(검정·흰색 포함) 쓰고,
  // 없으면 표지에서 눈에 띄는 색을 뽑고, 표지도 무채색이면 정해 둔 색을 씁니다.
  const color =
    colorOf(spine.image, spineColor) ??
    colorOf(await probeImage(thumbnailUrl(goodsNo)), dominantColor) ??
    fallbackColor(goodsNo);
  return {
    yes24_goods_no: goodsNo,
    title: detail.title,
    author: detail.author,
    publisher: detail.publisher,
    published_on: detail.publishedOn,
    page_count: detail.pageCount,
    width_mm: detail.widthMm,
    height_mm: detail.heightMm,
    thickness_mm: detail.thicknessMm,
    cover_url: coverUrl(goodsNo),
    spine_url: spine.hasSpine ? spineUrl(goodsNo) : "",
    has_spine: spine.hasSpine,
    spine_width_px: spine.image?.width ?? null,
    spine_height_px: spine.image?.height ?? null,
    color,
  };
}

// 테스트에서 캐시와 대기열을 비웁니다.
export function resetYes24State() {
  gapMs = MIN_GAP_MS;
  paceImages = false;
  searchCache.clear();
  queue = Promise.resolve();
  lastRequestAt = 0;
}
