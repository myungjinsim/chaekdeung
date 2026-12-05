import { readFileSync } from "node:fs";
import path from "node:path";
import { encode } from "jpeg-js";
import * as yes24 from "../src/services/yes24.service";

const fixture = (name: string) => readFileSync(path.join(__dirname, "fixtures", name), "utf8");
const searchHtml = fixture("yes24-search.html");
const detailHtml = fixture("yes24-detail.html");

// 시험용 JPEG: 지정한 크기의 단색 그림
function jpeg(width: number, height: number, [r, g, b]: [number, number, number]) {
  const data = Buffer.alloc(width * height * 4);
  for (let index = 0; index < data.length; index += 4) data.set([r, g, b, 255], index);
  return encode({ data, width, height }, 90).data;
}
const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html" } });
const image = (bytes: Uint8Array, etag = "\\\\TTT\\TOTO\\479257691xl_2025.JPG") =>
  new Response(Buffer.from(bytes), { status: 200, headers: { "content-type": "image/jpeg", etag } });
let fetchMock: jest.SpiedFunction<typeof fetch>;
beforeEach(() => {
  yes24.resetYes24State();
  fetchMock = jest.spyOn(globalThis, "fetch");
});
afterEach(() => jest.restoreAllMocks());

describe("검색 결과 읽기", () => {
  test("실제 검색 페이지 조각에서 상품번호·제목·저자·출판사·출간월을 읽는다", () => {
    const items = yes24.parseSearchHtml(searchHtml);
    expect(items).toHaveLength(4);
    expect(items[0]).toEqual({
      goodsNo: 108422348,
      title: "채식주의자",
      author: "한강 저",
      publisher: "창비",
      publishedOn: "2022-03",
      thumbnailUrl: "https://image.yes24.com/goods/108422348/L",
      spineUrl: "https://image.yes24.com/goods/108422348/SIDE/XL",
    });
    // 저자가 여러 명이면 "정보 더 보기" 펼침 영역은 빼고 읽는다
    expect(items[3].author).toMatch(/저 외 \d+명$/);
    expect(items[3].author).not.toMatch(/더 보기|감추기/);
    for (const item of items) expect(item.thumbnailUrl).toBe(`https://image.yes24.com/goods/${item.goodsNo}/L`);
  });
  test("결과가 없다는 안내 페이지는 빈 목록으로 읽는다", () => {
    expect(yes24.parseSearchHtml(fixture("yes24-search-empty.html"))).toEqual([]);
  });
  test("페이지 구조가 바뀌어 알아볼 수 없으면 오류(502)로 알린다", () => {
    for (const broken of ["", "<html><body>점검 중입니다</body></html>", '<ul id="yesSchList"></ul>'])
      expect(() => yes24.parseSearchHtml(broken)).toThrow(expect.objectContaining({ statusCode: 502 }));
  });
});

describe("검색 요청", () => {
  test("고정된 예스24 주소로만 요청하고, 같은 검색어는 다시 요청하지 않는다", async () => {
    fetchMock.mockResolvedValue(html(searchHtml));
    const first = await yes24.searchBooks("  채식주의자  ");
    const second = await yes24.searchBooks("채식주의자");
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe("https://www.yes24.com/Product/Search");
    expect(url.searchParams.get("query")).toBe("채식주의자");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });
  test("검색어에 주소나 기호를 넣어도 요청 주소의 호스트는 바뀌지 않는다", async () => {
    fetchMock.mockImplementation(async () => html(searchHtml));
    for (const query of ["https://evil.example/", "a&domain=ALL#x", "../../etc/passwd", "@internal:8080"]) {
      await yes24.searchBooks(query);
      const url = new URL(String(fetchMock.mock.calls.at(-1)![0]));
      expect(url.hostname).toBe("www.yes24.com");
      expect(url.pathname).toBe("/Product/Search");
      expect(url.searchParams.get("query")).toBe(query);
      expect(url.searchParams.get("domain")).toBe("BOOK");
    }
  });
  test.each([undefined, 123, "", "   ", "가".repeat(61)])("잘못된 검색어 %p는 예스24에 묻지 않고 거절한다", async (query) => {
    await expect(yes24.searchBooks(query)).rejects.toMatchObject({ statusCode: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  test("예스24가 다른 곳으로 돌려보내거나 연결에 실패하면 502로 알리고, 실패는 기억해 두지 않는다", async () => {
    fetchMock.mockResolvedValueOnce(html("", 302));
    await expect(yes24.searchBooks("소설")).rejects.toMatchObject({ statusCode: 502 });
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    await expect(yes24.searchBooks("소설")).rejects.toMatchObject({ statusCode: 502 });
    fetchMock.mockResolvedValueOnce(html(searchHtml));
    await expect(yes24.searchBooks("소설")).resolves.toHaveLength(4);
  });
});

describe("상품번호", () => {
  test.each(["108422348", 108422348, "1"])("숫자 %p는 받는다", (value) => {
    expect(yes24.goodsNoField(value)).toBe(Number(value));
  });
  test.each([undefined, null, "", "0", "-1", "12a", "1/SIDE/XL", "../1", "1?x=2", "https://example.com/1", "1".repeat(13), 1.5, {}])(
    "숫자가 아닌 %p는 거절한다",
    (value) => {
      expect(() => yes24.goodsNoField(value)).toThrow(expect.objectContaining({ statusCode: 400 }));
    },
  );
});

describe("책 상세 읽기", () => {
  test("실제 상세 페이지 조각에서 제목·저자·출판사·출간일·쪽수·크기를 읽는다", () => {
    expect(yes24.parseDetailHtml(detailHtml)).toEqual({
      title: "채식주의자",
      author: "한강 저",
      publisher: "창비",
      publishedOn: "2022-03-28",
      pageCount: 276,
      widthMm: 128,
      heightMm: 194,
      thicknessMm: 20,
    });
  });
  test("쪽수·크기가 없거나 두께가 빠진 책도 읽고, 책이 아닌 페이지는 받지 않는다", () => {
    const ld = '<script type="application/ld+json">{"@type": ["Book","Product"], "name": "얇은 책"}</script>';
    expect(yes24.parseDetailHtml(`${ld}<h2 class="gd_name">얇은 책</h2>`)).toMatchObject({
      title: "얇은 책",
      pageCount: null,
      widthMm: null,
      thicknessMm: null,
    });
    const spec = '<th class="txt" scope="row">쪽수, 무게, 크기</th>\n<td class="txt lastCol">쪽수확인중 | 128*188mm</td>';
    expect(yes24.parseDetailHtml(`<h2 class="gd_name">시집</h2><table><tr>${spec}</tr></table>`)).toMatchObject({
      pageCount: null,
      widthMm: 128,
      heightMm: 188,
      thicknessMm: null,
    });
    expect(yes24.parseDetailHtml("<html><body>없는 상품</body></html>")).toBeNull();
    expect(yes24.parseDetailHtml('<script type="application/ld+json">{"@type":"Product","name":"머그컵"}</script><h2 class="gd_name">머그컵</h2>')).toBeNull();
  });
  test("없는 상품번호(안내 페이지로 넘김)는 404로 알린다", async () => {
    fetchMock.mockResolvedValue(html("", 302));
    await expect(yes24.fetchBookDetail(999999999)).rejects.toMatchObject({ statusCode: 404 });
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://www.yes24.com/product/goods/999999999");
  });
});

describe("책등 사진 판별", () => {
  test("세로로 긴 실제 사진은 책등 사진으로 인정한다", async () => {
    fetchMock.mockResolvedValue(image(jpeg(60, 600, [20, 60, 140])));
    const { hasSpine, image: found } = await yes24.probeSpine(108422348);
    expect(hasSpine).toBe(true);
    expect(found).toMatchObject({ width: 60, height: 600 });
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://image.yes24.com/goods/108422348/SIDE/XL");
  });
  test("200으로 오는 대체 그림(Noimg)과 책등 모양이 아닌 그림은 '없음'으로 본다", async () => {
    fetchMock.mockResolvedValueOnce(image(jpeg(60, 600, [200, 200, 200]), "\\\\TTT\\TOTO\\\\Noimg_XL.jpgxl_2026.JPG"));
    expect((await yes24.probeSpine(1)).hasSpine).toBe(false);
    fetchMock.mockResolvedValueOnce(image(jpeg(420, 600, [200, 200, 200]), ""));
    expect((await yes24.probeSpine(2)).hasSpine).toBe(false);
    fetchMock.mockResolvedValueOnce(new Response("not an image", { status: 200 }));
    expect((await yes24.probeSpine(3)).hasSpine).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error("network"));
    expect((await yes24.probeSpine(4)).hasSpine).toBe(false);
  });
});

describe("책 정보 만들기", () => {
  const answer = (spine: Response, cover: Response) =>
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/product/goods/")) return html(detailHtml);
      return url.endsWith("/SIDE/XL") ? spine.clone() : cover.clone();
    });
  test("책등 사진이 있으면 사진 주소·크기를 저장하고 색도 책등에서 그대로 뽑는다(검정 책등은 검정)", async () => {
    answer(image(jpeg(60, 600, [8, 8, 8])), image(jpeg(120, 180, [200, 40, 40])));
    const book = await yes24.loadBook(108422348);
    expect(book).toMatchObject({
      yes24_goods_no: 108422348,
      title: "채식주의자",
      cover_url: "https://image.yes24.com/goods/108422348/XL",
      spine_url: "https://image.yes24.com/goods/108422348/SIDE/XL",
      has_spine: true,
      spine_width_px: 60,
      spine_height_px: 600,
    });
    expect(book.color).toMatch(/^#0[0-9a-f]0[0-9a-f]0[0-9a-f]$/);
  });
  test("책등 사진이 없으면 주소를 비우고 표지의 대표색을 쓴다", async () => {
    answer(image(jpeg(420, 600, [210, 210, 210]), "Noimg_XL.jpg"), image(jpeg(120, 180, [200, 40, 40])));
    const book = await yes24.loadBook(108422348);
    expect(book).toMatchObject({ has_spine: false, spine_url: "", spine_width_px: null, spine_height_px: null });
    const [r, g, b] = [1, 3, 5].map((index) => parseInt(book.color!.slice(index, index + 2), 16));
    expect(r).toBeGreaterThan(150);
    expect(g).toBeLessThan(90);
    expect(b).toBeLessThan(90);
  });
  test("표지도 무채색이면 정해 둔 색 가운데 하나를 쓰고, 같은 책은 늘 같은 색이다", async () => {
    answer(image(jpeg(420, 600, [210, 210, 210]), "Noimg_XL.jpg"), image(jpeg(120, 180, [250, 250, 250])));
    const first = (await yes24.loadBook(108422348)).color;
    const second = (await yes24.loadBook(108422348)).color;
    expect(first).toMatch(/^#[0-9a-f]{6}$/);
    expect(second).toBe(first);
  });
});
