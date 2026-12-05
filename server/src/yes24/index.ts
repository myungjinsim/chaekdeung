import type { BookInsert } from "../types/database.types";
import HttpError from "../utils/httpError";
import { colorOfJpeg, dominantColor, fallbackColor, spineColor } from "./color";
import { fetchBookDetail } from "./detail";
import { resetRequestState } from "./request";
import { clearSearchCache } from "./search";
import { type ImageProbe, coverUrl, probeImage, probeSpine, spineUrl, thumbnailUrl } from "./spine";

// ---------------------------------------------------------------------------
// 예스24 중계. 화면은 예스24를 직접 부르지 않고 이 폴더만 거칩니다.
//   request.ts : 요청 보내기(고정된 주소, 요청 간격)
//   search.ts  : 책 검색
//   detail.ts  : 책 상세(제목·저자·쪽수·판형)
//   spine.ts   : 이미지 주소와 책등 사진 판별
//   color.ts   : 대표색
//   index.ts   : 상품번호 하나로 책 한 권의 정보를 모으기(loadBook)
// ---------------------------------------------------------------------------
export { slowDownYes24 } from "./request";
export { type Yes24SearchItem, parseSearchHtml, searchBooks, searchQueryField } from "./search";
export { type Yes24Detail, fetchBookDetail, parseDetailHtml } from "./detail";
export { coverUrl, probeSpine, spineUrl, thumbnailUrl } from "./spine";

// 상품번호는 숫자만 받습니다. 주소 조각이나 다른 문자가 섞이면 거절합니다.
export function goodsNoField(value: unknown): number {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !/^[1-9]\d{0,11}$/.test(text))
    throw new HttpError(400, "예스24 상품번호가 올바르지 않습니다.");
  return Number(text);
}

const colorOf = (image: ImageProbe | null, pick: typeof dominantColor) => (image?.real ? colorOfJpeg(image.bytes, pick) : null);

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
  clearSearchCache();
  resetRequestState();
}
