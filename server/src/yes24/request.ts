import HttpError from "../utils/httpError";

// 예스24로 나가는 요청을 한 곳에서 보냅니다.
// 요청하는 주소는 아래 상수로 고정되어 있고 받는 입력은 "검색어"와 "상품번호(숫자)" 둘뿐이라,
// 이 서버를 이용해 임의의 주소(내부망 등)로 요청을 보내게 만들 수 없습니다.
export const SEARCH_URL = "https://www.yes24.com/Product/Search";
export const GOODS_URL = "https://www.yes24.com/product/goods";
export const IMAGE_URL = "https://image.yes24.com/goods";
const REQUEST_HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; chaekdeung/1.0; university course project)",
  "Accept-Language": "ko-KR,ko;q=0.9",
  // 이 쿠키가 없으면 예스24가 검색 주소를 첫 화면으로 돌려보냅니다(2026-12 확인).
  Cookie: "yes24_glbola_redirect=validationcheck=true|nation_id=south",
};
const TIMEOUT_MS = 7000;
export const MAX_HTML_BYTES = 3_000_000;
export const MAX_IMAGE_BYTES = 1_500_000;
const MIN_GAP_MS = 350;

// 예스24 페이지 요청은 한 번에 하나씩, 최소 간격을 두고 보냅니다.
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;
let gapMs = MIN_GAP_MS;
let paceImages = false;
export const imagesArePaced = () => paceImages;
// 시드를 만들 때처럼 한꺼번에 많이 받을 때는 이미지 요청까지 포함해 간격을 넓힙니다.
export function slowDownYes24(ms: number) {
  gapMs = Math.max(ms, MIN_GAP_MS);
  paceImages = true;
}
export function politely<T>(task: () => Promise<T>): Promise<T> {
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

export async function fetchBytes(url: string, maxBytes: number) {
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

// 테스트에서 대기열과 간격을 처음 상태로 돌립니다.
export function resetRequestState() {
  gapMs = MIN_GAP_MS;
  paceImages = false;
  queue = Promise.resolve();
  lastRequestAt = 0;
}
