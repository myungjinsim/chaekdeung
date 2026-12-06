jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
  getUserSupabase: jest.fn(),
  getVisitorSupabase: jest.fn(),
}));
jest.mock("../src/yes24", () => ({
  ...jest.requireActual("../src/yes24"),
  loadBook: jest.fn(),
  searchBooks: jest.fn(),
}));
jest.mock("../src/services/storage.service", () => ({
  ...jest.requireActual("../src/services/storage.service"),
  getSpineStorage: jest.fn(),
}));
import { encode } from "jpeg-js";
import { getSupabase, getUserSupabase, getVisitorSupabase } from "../src/config/supabase";
import * as books from "../src/services/books.service";
import * as follows from "../src/services/follows.service";
import * as quotes from "../src/services/quotes.service";
import * as recommendations from "../src/services/recommendations.service";
import * as reviews from "../src/services/reviews.service";
import * as shelf from "../src/services/shelf.service";
import * as shelves from "../src/services/shelves.service";
import * as spines from "../src/services/spineSubmissions.service";
import { getSpineStorage } from "../src/services/storage.service";
import * as users from "../src/services/users.service";
import * as yes24 from "../src/yes24";
import type { AppUser } from "../src/types/auth.types";

// supabase-js의 이어 쓰는 질의(from().select().eq()...)를 흉내 냅니다.
// 마지막 결과는 single/maybeSingle 또는 await(then)로 받습니다.
function fakeClient() {
  const query: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const method of ["select", "insert", "update", "delete", "eq", "in", "or", "gt", "order", "limit", "range"])
    query[method] = jest.fn(() => query);
  query.single = jest.fn();
  query.maybeSingle = jest.fn();
  const list = jest.fn().mockResolvedValue({ data: [], error: null, count: 0 });
  query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => list().then(resolve, reject);
  return { client: { from: jest.fn(() => query), rpc: jest.fn() }, query, list };
}
let service: ReturnType<typeof fakeClient>;
let member: ReturnType<typeof fakeClient>;
let visitor: ReturnType<typeof fakeClient>;
const storage = { savePending: jest.fn(), readPending: jest.fn(), removePending: jest.fn(), publish: jest.fn(), unpublish: jest.fn() };

const actor: AppUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "real@example.test",
  name: "실제 회원",
  provider: "email",
  userType: "user",
  isActive: true,
  createdAt: "",
  updatedAt: "",
};
const otherId = "22222222-2222-4222-8222-222222222222";
const bookRow = {
  id: 7,
  yes24_goods_no: 108422348,
  title: "채식주의자",
  author: "한강 저",
  publisher: "창비",
  published_on: "2022-03-28",
  page_count: 276,
  width_mm: 128,
  height_mm: 194,
  thickness_mm: 20,
  cover_url: "https://image.yes24.com/goods/108422348/XL",
  spine_url: "",
  has_spine: false,
  spine_width_px: null,
  spine_height_px: null,
  spine_submitted_by: null,
  color: "#537aba",
  created_at: "2026-12-01",
  updated_at: "2026-12-01",
};
const itemRow = { id: 3, user_id: actor.id, book_id: 7, status: "to_read", added_at: "", finished_at: null, recommendation_id: null, found_from: null, found_from_name: "", updated_at: "" };
const reviewRow = { id: 5, user_id: otherId, book_id: 7, body: "감상", rating: 4, like_count: 2, created_at: "", updated_at: "" };

beforeEach(() => {
  jest.clearAllMocks();
  service = fakeClient();
  member = fakeClient();
  visitor = fakeClient();
  jest.mocked(getSupabase).mockReturnValue(service.client as unknown as ReturnType<typeof getSupabase>);
  jest.mocked(getUserSupabase).mockReturnValue(member.client as unknown as ReturnType<typeof getUserSupabase>);
  jest.mocked(getVisitorSupabase).mockReturnValue(visitor.client as unknown as ReturnType<typeof getVisitorSupabase>);
  jest.mocked(getSpineStorage).mockReturnValue(storage);
  for (const mock of Object.values(storage)) mock.mockReset().mockResolvedValue(undefined);
});

describe("책장", () => {
  test("꽂는 사람·상태는 요청 본문이 아니라 검증한 계정과 기본값을 쓰고, 회원 토큰으로 넣는다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 7 }, error: null });
    member.query.single.mockResolvedValue({ data: itemRow, error: null });
    service.list.mockResolvedValue({ data: [bookRow], error: null });
    const item = await shelf.addToShelf(
      { bookId: 7, user_id: otherId, userId: otherId, finished_at: "2000-01-01", id: 99, found_from: otherId },
      actor,
      "member-token",
    );
    expect(getUserSupabase).toHaveBeenCalledWith("member-token");
    expect(member.query.insert).toHaveBeenCalledWith({ user_id: actor.id, book_id: 7, status: "to_read" });
    expect(item).toMatchObject({ id: 3, status: "to_read", book: { id: 7, title: "채식주의자" } });
  });
  test("꽂을 때 상태를 고를 수 있고(다 읽은 책으로), 정해진 세 가지가 아니면 400이다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 7 }, error: null });
    member.query.single.mockResolvedValue({ data: { ...itemRow, status: "done" }, error: null });
    service.list.mockResolvedValue({ data: [bookRow], error: null });
    await shelf.addToShelf({ bookId: 7, status: "done" }, actor, "t");
    expect(member.query.insert).toHaveBeenCalledWith({ user_id: actor.id, book_id: 7, status: "done" });
    await expect(shelf.addToShelf({ bookId: 7, status: "finished" }, actor, "t")).rejects.toMatchObject({ statusCode: 400 });
  });
  test("책 순서 바꾸기는 회원 토큰으로 DB 함수를 한 번 부르고, 번호 목록이 올바르지 않으면 DB에 묻지 않는다", async () => {
    member.client.rpc.mockResolvedValue({ data: 2, error: null });
    await expect(shelf.reorderShelf({ itemIds: [5, "3", 9], user_id: otherId }, "member-token")).resolves.toEqual({ itemIds: [5, 3, 9] });
    expect(getUserSupabase).toHaveBeenCalledWith("member-token");
    expect(member.client.rpc).toHaveBeenCalledTimes(1);
    expect(member.client.rpc).toHaveBeenCalledWith("chaekdeung_reorder_shelf", { p_item_ids: [5, 3, 9] });
    expect(service.client.rpc).not.toHaveBeenCalled();
    member.client.rpc.mockClear();
    for (const body of [{}, { itemIds: [] }, { itemIds: "3,5" }, { itemIds: [3, 3] }, { itemIds: [3, -1] }, { itemIds: [3, "x"] }])
      await expect(shelf.reorderShelf(body, "t")).rejects.toMatchObject({ statusCode: 400 });
    expect(member.client.rpc).not.toHaveBeenCalled();
  });
  test("책 순서 바꾸기: 남의 책이 섞이면 403, 그사이 책장이 바뀌었으면 409로 알린다", async () => {
    member.client.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "NOT_OWN_SHELF_ITEM" } });
    await expect(shelf.reorderShelf({ itemIds: [1, 2] }, "t")).rejects.toMatchObject({ statusCode: 403 });
    member.client.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "SHELF_ORDER_MISMATCH" } });
    await expect(shelf.reorderShelf({ itemIds: [1, 2] }, "t")).rejects.toMatchObject({ statusCode: 409 });
  });
  test("내 책장은 주인이 정한 순서(position)대로 읽는다", async () => {
    await shelf.listMyShelf(actor, "member-token");
    expect(member.query.order).toHaveBeenNthCalledWith(1, "position");
  });
  test("내 책장은 꽂은 책과 내 감상평을 함께 받고(서로 기다리지 않음), 감상평을 책에 붙여 돌려준다", async () => {
    // 회원 토큰으로 읽는 두 조회(꽂은 책, 내 감상평)가 같은 목록을 돌려주도록 흉내 냅니다.
    member.list.mockResolvedValue({ data: [{ ...itemRow, book_id: 7 }], error: null });
    service.list.mockResolvedValue({ data: [bookRow], error: null });
    const list = await shelf.listMyShelf(actor, "member-token");
    expect(list).toHaveLength(1);
    expect(list[0].book.id).toBe(7);
    // shelf_items, reviews, quotes를 책 목록을 기다리지 않고 요청한다(모두 회원 토큰, 본인 것만)
    expect((member.client.from.mock.calls as unknown[][]).map((call) => call[0])).toEqual(["shelf_items", "reviews", "quotes"]);
    expect(member.query.in).not.toHaveBeenCalled();
    // 같은 목록이 문장의 책 번호로도 읽히므로(흉내), 그 책에서 모은 문장이 1개로 세어진다
    expect(list[0].quoteCount).toBe(1);
  });
  test("처음 꽂는 책은 서버가 예스24에서 읽은 값으로만 공용 목록에 넣는다(화면이 보낸 제목은 쓰지 않음)", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    jest.mocked(yes24.loadBook).mockResolvedValue({ yes24_goods_no: 108422348, title: "채식주의자", color: "#537aba" });
    service.query.single.mockResolvedValue({ data: bookRow, error: null });
    member.query.single.mockResolvedValue({ data: itemRow, error: null });
    service.list.mockResolvedValue({ data: [bookRow], error: null });
    await shelf.addToShelf({ goodsNo: "108422348", title: "지어낸 제목", cover_url: "https://evil.example/x.png" }, actor, "t");
    expect(yes24.loadBook).toHaveBeenCalledWith(108422348);
    expect(service.query.insert).toHaveBeenCalledWith({ yes24_goods_no: 108422348, title: "채식주의자", color: "#537aba" });
  });
  test.each([
    [{}, 400],
    [{ goodsNo: "1/SIDE/XL" }, 400],
    [{ goodsNo: "https://internal.example/" }, 400],
    [{ bookId: "abc" }, 400],
    [{ bookId: 7, status: "burned" }, 400],
    [null, 400],
  ])("잘못된 입력 %p은(는) %p로 거절하고 예스24를 부르지 않는다", async (input, status) => {
    await expect(shelf.addToShelf(input, actor, "t")).rejects.toMatchObject({ statusCode: status });
    expect(yes24.loadBook).not.toHaveBeenCalled();
  });
  test("이미 꽂힌 책은 409로 알린다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 7 }, error: null });
    member.query.single.mockResolvedValue({ data: null, error: { code: "23505", message: "duplicate key" } });
    await expect(shelf.addToShelf({ bookId: 7 }, actor, "t")).rejects.toMatchObject({ statusCode: 409 });
  });
  test("남의 책장에서 꽂을 때 '발견한 곳'의 닉네임은 화면이 보낸 값이 아니라 서버가 찾은 값이다", async () => {
    service.query.maybeSingle
      .mockResolvedValueOnce({ data: { id: 7 }, error: null }) // 책이 있는지
      .mockResolvedValueOnce({ data: { id: otherId }, error: null }) // 책장 주인이 있는(정지되지 않은) 회원인지
      .mockResolvedValueOnce({ data: { id: 1 }, error: null }); // 그 책장에 이 책이 있는지
    service.list
      .mockResolvedValueOnce({ data: [{ id: otherId, name: "책장 주인" }], error: null })
      .mockResolvedValue({ data: [bookRow], error: null });
    member.query.single.mockResolvedValue({ data: { ...itemRow, found_from: otherId, found_from_name: "책장 주인" }, error: null });
    await shelf.addToShelf({ bookId: 7, fromOwnerId: otherId, found_from_name: "지어낸 이름" }, actor, "t");
    expect(member.query.insert).toHaveBeenCalledWith({
      user_id: actor.id,
      book_id: 7,
      status: "to_read",
      found_from: otherId,
      found_from_name: "책장 주인",
    });
  });
  test("그 책장에 없는 책이거나 내 책장을 가리키면 '발견한 곳'을 남기지 않는다", async () => {
    service.query.maybeSingle
      .mockResolvedValueOnce({ data: { id: 7 }, error: null })
      .mockResolvedValueOnce({ data: { id: otherId }, error: null })
      .mockResolvedValueOnce({ data: null, error: null }); // 그 책장에 이 책이 없음
    member.query.single.mockResolvedValue({ data: itemRow, error: null });
    service.list.mockResolvedValue({ data: [bookRow], error: null });
    await shelf.addToShelf({ bookId: 7, fromOwnerId: otherId }, actor, "t");
    expect(member.query.insert).toHaveBeenLastCalledWith({ user_id: actor.id, book_id: 7, status: "to_read" });
    service.query.maybeSingle
      .mockResolvedValueOnce({ data: { id: 7 }, error: null })
      .mockResolvedValueOnce({ data: { id: actor.id }, error: null });
    await shelf.addToShelf({ bookId: 7, fromOwnerId: actor.id }, actor, "t");
    expect(member.query.insert).toHaveBeenLastCalledWith({ user_id: actor.id, book_id: 7, status: "to_read" });
  });
  test("RLS가 막아 0행이 바뀌면 403, 행이 없으면 404로 알린다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 3 }, error: null });
    member.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(shelf.updateShelfItem("3", { status: "done" }, "other-token")).rejects.toMatchObject({ statusCode: 403 });
    await expect(shelf.removeShelfItem("3", "other-token")).rejects.toMatchObject({ statusCode: 403 });
    service.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(shelf.updateShelfItem("99", { status: "done" }, "t")).rejects.toMatchObject({ statusCode: 404 });
    await expect(shelf.updateShelfItem("3", { status: "finished" }, "t")).rejects.toMatchObject({ statusCode: 400 });
    expect(member.query.update).toHaveBeenCalledTimes(1);
  });
});

describe("남의 책장", () => {
  test("주소가 회원 ID 모양이 아니면 DB에 묻지 않고 404, 없는 회원·정지된 회원도 같은 404다", async () => {
    service.client.rpc.mockResolvedValue({ data: null, error: null });
    for (const address of ["", "abc", "../../etc", "1 or 1=1", undefined, 12345, "22222222-2222-4222-8222-22222222222"]) {
      await expect(shelves.getSharedShelf(address)).rejects.toMatchObject({ statusCode: 404, message: shelves.SHELF_NOT_FOUND });
    }
    expect(service.client.rpc).not.toHaveBeenCalled();
    await expect(shelves.getSharedShelf(otherId)).rejects.toMatchObject({ statusCode: 404, message: shelves.SHELF_NOT_FOUND });
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_shelf_view", { p_owner_id: otherId, p_viewer_id: null });
  });
  test("책장 응답에는 주인의 ID와 닉네임만 있고, 남이 한 추천의 메모는 DB가 준 그대로(없으면 null)다", async () => {
    service.client.rpc.mockResolvedValue({
      data: {
        owner_id: otherId,
        owner_name: "책장 주인",
        follower_count: 2,
        viewer_follow_id: 9,
        items: [{ id: 1, status: "done", added_at: "", finished_at: "", book: bookRow, review: null, recommended_by_name: null }],
        recommendations: [{ id: 9, created_at: "", book: bookRow, recommender_name: "추천한 사람", mine: false, memo: null }],
      },
      error: null,
    });
    const result = await shelves.getSharedShelf(otherId, actor);
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_shelf_view", { p_owner_id: otherId, p_viewer_id: actor.id });
    // 문장 수는 DB가 주면 그대로, 주지 않으면(문장 표를 만들기 전의 DB) 0으로 둔다
    expect(result.quoteCount).toBe(0);
    expect(result.items[0].quoteCount).toBe(0);
    expect(result).toMatchObject({ ownerId: otherId, ownerName: "책장 주인", followerCount: 2, viewer: { isOwner: false, followId: 9 } });
    expect(result.recommendations[0]).toMatchObject({ recommenderName: "추천한 사람", memo: null, mine: false });
    expect(JSON.stringify(result)).not.toMatch(/email|@/);
  });
  const shelfJson = {
    owner_id: otherId,
    owner_name: "책장 주인",
    follower_count: 0,
    viewer_follow_id: null,
    items: [{ id: 1, status: "done", added_at: "", finished_at: "", book: bookRow, review: null, recommended_by_name: null }],
    recommendations: [],
  };
  test("무작위 책장은 고르기와 책장 보기를 DB 함수 하나로 한 번에 받고, 없으면 null이다", async () => {
    service.client.rpc.mockResolvedValueOnce({ data: shelfJson, error: null });
    const result = await shelves.getRandomShelf(otherId, actor);
    expect(result).toMatchObject({ ownerId: otherId, ownerName: "책장 주인", viewer: { isOwner: false, followId: null } });
    expect(service.client.rpc).toHaveBeenCalledTimes(1);
    // 본인 책장(보는 사람)과 방금 본 책장을 빼고 고르게 한다
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_random_shelf_view", {
      p_viewer_id: actor.id,
      p_exclude_owner_id: otherId,
      p_min_books: 3,
    });
    service.client.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await shelves.getRandomShelf(undefined)).toBeNull();
    // 방금 본 책장으로 이상한 값이 와도 무시한다
    service.client.rpc.mockResolvedValue({ data: null, error: null });
    await shelves.getRandomShelf("'; drop table books; --");
    expect(service.client.rpc).toHaveBeenLastCalledWith("chaekdeung_random_shelf_view", {
      p_viewer_id: null,
      p_exclude_owner_id: null,
      p_min_books: 3,
    });
  });
  test("한 번에 받는 함수가 아직 없는 DB에서는 예전처럼 고른 뒤 따로 받고, 없다는 것을 5분간 기억한다", async () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(1_000);
    const missing = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    service.client.rpc
      .mockResolvedValueOnce(missing)
      .mockResolvedValueOnce({ data: null, error: null }) // 방금 본 책장을 빼면 고를 책장이 없음
      .mockResolvedValueOnce({ data: otherId, error: null }) // 빼지 않으면 그 책장
      .mockResolvedValueOnce({ data: shelfJson, error: null });
    expect(await shelves.getRandomShelf(otherId, actor)).toMatchObject({ ownerId: otherId });
    expect(service.client.rpc.mock.calls.map((call) => call[0])).toEqual([
      "chaekdeung_random_shelf_view",
      "chaekdeung_random_shelf",
      "chaekdeung_random_shelf",
      "chaekdeung_shelf_view",
    ]);
    expect(service.client.rpc).toHaveBeenNthCalledWith(2, "chaekdeung_random_shelf", { p_exclude_user_id: actor.id, p_exclude_owner_id: otherId, p_min_books: 3 });
    expect(service.client.rpc).toHaveBeenNthCalledWith(3, "chaekdeung_random_shelf", { p_exclude_user_id: actor.id, p_exclude_owner_id: null, p_min_books: 3 });
    // 5분 안에는 없는 함수를 다시 부르지 않는다
    service.client.rpc.mockClear();
    service.client.rpc.mockResolvedValue({ data: null, error: null });
    clock.mockReturnValue(1_000 + 4 * 60_000);
    expect(await shelves.getRandomShelf(undefined)).toBeNull();
    expect(service.client.rpc).toHaveBeenCalledTimes(1);
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_random_shelf", expect.anything());
    // 5분이 지나면 다시 한 번에 받기를 시도한다
    service.client.rpc.mockClear();
    clock.mockReturnValue(1_000 + 6 * 60_000);
    await shelves.getRandomShelf(undefined);
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_random_shelf_view", expect.anything());
    clock.mockRestore();
  });
  test("책장 찾기: 검색어를 다듬어 DB 함수 한 번으로 찾고, 이메일 없이 화면용 모양으로 돌려준다", async () => {
    service.client.rpc.mockResolvedValue({
      data: [
        {
          owner_id: otherId,
          owner_name: "책장 주인",
          book_count: 12,
          done_count: 5,
          follower_count: 3,
          viewer_follow_id: 9,
          overlap_count: 2,
          items: [{ id: 1, status: "done", book: bookRow }],
        },
      ],
      error: null,
    });
    const result = await shelves.searchShelves("  주인  ", actor);
    expect(service.client.rpc).toHaveBeenCalledTimes(1);
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_search_shelves", { p_query: "주인", p_viewer_id: actor.id, p_limit: 20, p_preview: 8 });
    expect(result).toEqual([
      {
        ownerId: otherId,
        ownerName: "책장 주인",
        bookCount: 12,
        doneCount: 5,
        followerCount: 3,
        viewer: { isOwner: false, followId: 9, overlapCount: 2 },
        items: [expect.objectContaining({ id: 1, status: "done", book: expect.objectContaining({ id: 7, title: "채식주의자" }) })],
      },
    ]);
    expect(JSON.stringify(result)).not.toMatch(/email|@/);
    // 비회원이 찾으면 보는 사람 없이 묻는다. %와 _는 그대로 넘긴다(글자 그대로 찾는 일은 DB 함수가 한다)
    await shelves.searchShelves("100%_");
    expect(service.client.rpc).toHaveBeenLastCalledWith("chaekdeung_search_shelves", { p_query: "100%_", p_viewer_id: null, p_limit: 20, p_preview: 8 });
  });
  test.each([
    ["없음", undefined],
    ["빈 글자", ""],
    ["공백뿐", "   "],
    ["21자", "가".repeat(21)],
    ["여러 개", ["a", "b"]],
    ["숫자", 123],
  ])("책장 찾기: 검색어가 %s이면 DB에 묻지 않고 400이다", async (_label, query) => {
    await expect(shelves.searchShelves(query)).rejects.toMatchObject({ statusCode: 400 });
    expect(service.client.rpc).not.toHaveBeenCalled();
  });
  test("책장 찾기: 검색어는 20자까지 받는다", async () => {
    service.client.rpc.mockResolvedValue({ data: [], error: null });
    expect(await shelves.searchShelves("가".repeat(20))).toEqual([]);
  });
});

describe("감상평과 좋아요", () => {
  test("공개 감상평 목록은 방문자 권한(RLS)으로 읽는다: 정지된 회원의 글은 DB 정책이 뺀다", async () => {
    visitor.list.mockResolvedValue({ data: [reviewRow], error: null });
    service.list.mockResolvedValue({ data: [{ id: otherId, name: "다른 회원" }], error: null });
    const list = await reviews.listReviews("7");
    expect(list[0]).toMatchObject({ bookId: 7, authorName: "다른 회원" });
    await reviews.getPopularReviews(undefined);
    await reviews.listReviews(undefined);
    expect(visitor.client.from).toHaveBeenCalledTimes(3);
    expect(visitor.client.from).toHaveBeenCalledWith("reviews");
    expect(service.client.from).not.toHaveBeenCalledWith("reviews");
  });
  test("글쓴이는 검증한 계정이고, 좋아요 수 같은 관리 값은 입력에서 받지 않는다", async () => {
    member.query.single.mockResolvedValue({ data: { ...reviewRow, user_id: actor.id }, error: null });
    await reviews.createReview({ bookId: 7, body: "  좋았다  ", rating: 5, user_id: otherId, like_count: 100 }, actor, "t");
    expect(member.query.insert).toHaveBeenCalledWith({ user_id: actor.id, book_id: 7, body: "좋았다", rating: 5 });
  });
  test.each([
    ["본문 없음", { bookId: 7 }],
    ["빈 본문", { bookId: 7, body: "   " }],
    ["3000자 초과", { bookId: 7, body: "가".repeat(3001) }],
    ["별점 6", { bookId: 7, body: "감상", rating: 6 }],
    ["별점 2.5", { bookId: 7, body: "감상", rating: 2.5 }],
    ["책 번호 없음", { body: "감상" }],
  ])("잘못된 감상평(%s)은 400으로 거절한다", async (_name, input) => {
    await expect(reviews.createReview(input, actor, "t")).rejects.toMatchObject({ statusCode: 400 });
    expect(member.query.insert).not.toHaveBeenCalled();
  });
  test("내 책장에 없는 책(외래 키 위반)은 400, 두 번째 감상평은 409로 알린다", async () => {
    member.query.single.mockResolvedValueOnce({ data: null, error: { code: "23503", message: "fk" } });
    await expect(reviews.createReview({ bookId: 7, body: "감상" }, actor, "t")).rejects.toMatchObject({ statusCode: 400 });
    member.query.single.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "dup" } });
    await expect(reviews.createReview({ bookId: 7, body: "감상" }, actor, "t")).rejects.toMatchObject({ statusCode: 409 });
  });
  test("남의 감상평 수정·삭제는 RLS가 0행으로 막고 서버는 403으로 답한다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: reviewRow, error: null });
    member.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(reviews.updateReview("5", { body: "남의 글 고치기" }, "t")).rejects.toMatchObject({ statusCode: 403 });
    await expect(reviews.deleteReview("5", "t")).rejects.toMatchObject({ statusCode: 403 });
    expect(member.query.update).toHaveBeenCalledWith({ body: "남의 글 고치기" });
  });
  test("자기 감상평에는 좋아요를 누를 수 없고, 이미 누른 좋아요는 그대로 성공으로 본다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { ...reviewRow, user_id: actor.id }, error: null });
    await expect(reviews.likeReview("5", actor, "t")).rejects.toMatchObject({ statusCode: 403 });
    expect(member.query.insert).not.toHaveBeenCalled();
    service.query.maybeSingle.mockResolvedValue({ data: reviewRow, error: null });
    member.list.mockResolvedValue({ data: null, error: { code: "23505", message: "dup" } });
    expect(await reviews.likeReview("5", actor, "t")).toEqual({ liked: true, likeCount: 2 });
    expect(member.query.insert).toHaveBeenCalledWith({ review_id: 5, user_id: actor.id });
  });
});

describe("문장 모으기", () => {
  const quoteRow = { id: 9, user_id: otherId, book_id: 7, body: "옮겨 적은 문장", page: 92, like_count: 3, created_at: "2026-12-01" };
  test("남기는 사람은 검증한 계정이고, 좋아요 수 같은 관리 값은 입력에서 받지 않으며, 회원 토큰으로 넣는다", async () => {
    member.query.single.mockResolvedValue({ data: { ...quoteRow, user_id: actor.id }, error: null });
    const quote = await quotes.createQuote({ bookId: 7, body: "  옮겨 적은 문장  ", page: "92", user_id: otherId, like_count: 100 }, actor, "member-token");
    expect(getUserSupabase).toHaveBeenCalledWith("member-token");
    expect(member.client.from).toHaveBeenCalledWith("quotes");
    expect(member.query.insert).toHaveBeenCalledWith({ user_id: actor.id, book_id: 7, body: "옮겨 적은 문장", page: 92 });
    expect(quote).toMatchObject({ id: 9, bookId: 7, userId: actor.id, authorName: actor.name, page: 92, likeCount: 3 });
    // 쪽수는 선택이다
    await quotes.createQuote({ bookId: 7, body: "쪽수 없는 문장" }, actor, "t");
    expect(member.query.insert).toHaveBeenLastCalledWith({ user_id: actor.id, book_id: 7, body: "쪽수 없는 문장", page: null });
    // 500자까지 받는다
    await quotes.createQuote({ bookId: 7, body: "가".repeat(500) }, actor, "t");
    expect(member.query.insert).toHaveBeenCalledTimes(3);
  });
  test.each([
    ["문장 없음", { bookId: 7 }],
    ["빈 문장", { bookId: 7, body: "   " }],
    ["501자", { bookId: 7, body: "가".repeat(501) }],
    ["쪽수 0", { bookId: 7, body: "문장", page: 0 }],
    ["쪽수 10000", { bookId: 7, body: "문장", page: 10000 }],
    ["쪽수 1.5", { bookId: 7, body: "문장", page: 1.5 }],
    ["쪽수가 글자", { bookId: 7, body: "문장", page: "구십이" }],
    ["책 번호 없음", { body: "문장" }],
    ["배열", ["문장"]],
  ])("잘못된 입력(%s)은 DB에 보내지 않고 400이다", async (_label, input) => {
    await expect(quotes.createQuote(input, actor, "t")).rejects.toMatchObject({ statusCode: 400 });
    expect(member.query.insert).not.toHaveBeenCalled();
  });
  test("내 책장에 없는 책에는 남길 수 없다(외래 키 오류 → 400 안내)", async () => {
    member.query.single.mockResolvedValue({ data: null, error: { code: "23503", message: "fk" } });
    await expect(quotes.createQuote({ bookId: 7, body: "문장" }, actor, "t")).rejects.toMatchObject({
      statusCode: 400,
      message: "내 책장에 꽂은 책에만 문장을 남길 수 있습니다.",
    });
  });
  test("책에서 모인 문장은 방문자 권한(RLS)으로 읽고 남긴 사람의 닉네임만 붙인다", async () => {
    visitor.list.mockResolvedValue({ data: [quoteRow], error: null });
    service.list.mockResolvedValue({ data: [{ id: otherId, name: "다른 회원" }], error: null });
    const list = await quotes.listQuotesOfBook("7");
    expect(visitor.client.from).toHaveBeenCalledWith("quotes");
    expect(service.client.from).not.toHaveBeenCalledWith("quotes");
    expect(visitor.query.order).toHaveBeenNthCalledWith(1, "like_count", { ascending: false });
    expect(list).toEqual([expect.objectContaining({ id: 9, bookId: 7, authorName: "다른 회원", body: "옮겨 적은 문장", page: 92, likeCount: 3 })]);
    expect(JSON.stringify(list)).not.toMatch(/email|@/);
    for (const bad of [undefined, ["7"], "abc", "0"]) await expect(quotes.listQuotesOfBook(bad)).rejects.toMatchObject({ statusCode: 400 });
  });
  test("회원이 모은 문장에는 어느 책인지 함께 오고, 없는 회원·정지된 회원·이상한 주소는 404다", async () => {
    visitor.list.mockResolvedValue({ data: [quoteRow], error: null });
    service.query.maybeSingle.mockResolvedValue({ data: { name: "책장 주인" }, error: null });
    service.list.mockResolvedValue({ data: [bookRow], error: null });
    const result = await quotes.listQuotesOfUser(otherId);
    expect(result.owner).toEqual({ id: otherId, name: "책장 주인" });
    expect(result.quotes[0]).toMatchObject({ id: 9, authorName: "책장 주인", book: { id: 7, title: "채식주의자", author: "한강 저" } });
    expect(JSON.stringify(result)).not.toMatch(/email|@/);
    // 정지된 회원(활성 프로필이 없음)
    service.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(quotes.listQuotesOfUser(otherId)).rejects.toMatchObject({ statusCode: 404 });
    // 주소가 회원 ID 모양이 아니면 DB에 묻지 않는다
    jest.clearAllMocks();
    for (const bad of ["", "abc", "1 or 1=1", undefined, ["x"]]) await expect(quotes.listQuotesOfUser(bad)).rejects.toMatchObject({ statusCode: 404 });
    expect(getSupabase).not.toHaveBeenCalled();
  });
  test("지우기: 없는 문장은 404, 남의 문장은 RLS가 막아 0행 → 403, 본인(또는 관리자)은 지워진다", async () => {
    service.query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(quotes.deleteQuote("9", "t")).rejects.toMatchObject({ statusCode: 404 });
    service.query.maybeSingle.mockResolvedValue({ data: quoteRow, error: null });
    member.query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(quotes.deleteQuote("9", "member-token")).rejects.toMatchObject({ statusCode: 403 });
    member.query.maybeSingle.mockResolvedValueOnce({ data: { id: 9 }, error: null });
    await expect(quotes.deleteQuote("9", "member-token")).resolves.toBeUndefined();
    expect(getUserSupabase).toHaveBeenLastCalledWith("member-token");
  });
  test("좋아요: 자기 문장에는 누를 수 없고, 이미 누른 것은 그대로 성공이며, 수는 DB가 센 값을 돌려준다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { ...quoteRow, user_id: actor.id }, error: null });
    await expect(quotes.likeQuote("9", actor, "t")).rejects.toMatchObject({ statusCode: 403 });
    expect(member.client.from).not.toHaveBeenCalled();
    service.query.maybeSingle.mockResolvedValue({ data: { ...quoteRow, like_count: 4 }, error: null });
    member.query.insert.mockReturnValueOnce(Promise.resolve({ error: { code: "23505", message: "dup" } }));
    expect(await quotes.likeQuote("9", actor, "member-token")).toEqual({ liked: true, likeCount: 4 });
    expect(member.query.insert).toHaveBeenCalledWith({ quote_id: 9, user_id: actor.id });
    // 정책이 막으면(자기 문장) 403
    member.query.insert.mockReturnValueOnce(Promise.resolve({ error: { code: "42501", message: "rls" } }));
    await expect(quotes.likeQuote("9", actor, "t")).rejects.toMatchObject({ statusCode: 403 });
    expect(await quotes.unlikeQuote("9", actor, "t")).toEqual({ liked: false, likeCount: 4 });
  });
});

describe("추천(회원 간 승인)", () => {
  test("메모·상품번호가 잘못되면 책장을 찾기도 전에 거절한다", async () => {
    for (const input of [{ ownerId: otherId, goodsNo: "1" }, { ownerId: otherId, goodsNo: "1", memo: " " }, { ownerId: otherId, goodsNo: "1", memo: "가".repeat(201) }, { ownerId: otherId, goodsNo: "x", memo: "메모" }])
      await expect(recommendations.createRecommendation(input, actor)).rejects.toMatchObject({ statusCode: 400 });
    expect(service.client.from).not.toHaveBeenCalled();
  });
  test("자기 책장에는 추천할 수 없고(예스24를 부르기 전에 거절), 추천한 사람은 검증한 계정이다", async () => {
    service.query.maybeSingle.mockResolvedValueOnce({ data: { id: actor.id }, error: null });
    await expect(recommendations.createRecommendation({ ownerId: actor.id, goodsNo: "108422348", memo: "메모" }, actor)).rejects.toMatchObject({ statusCode: 400 });
    expect(yes24.loadBook).not.toHaveBeenCalled();
    expect(service.client.rpc).not.toHaveBeenCalled();

    service.query.maybeSingle
      .mockResolvedValueOnce({ data: { id: otherId }, error: null })
      .mockResolvedValueOnce({ data: bookRow, error: null });
    service.client.rpc.mockResolvedValue({ data: [], error: null });
    await recommendations.createRecommendation({ ownerId: otherId, goodsNo: "108422348", memo: "  꼭 읽어 보세요  ", recommender_id: otherId }, actor);
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_create_recommendation", {
      p_owner_id: otherId,
      p_recommender_id: actor.id,
      p_book_id: 7,
      p_memo: "꼭 읽어 보세요",
    });
  });
  test.each([
    ["ALREADY_ON_SHELF", 409],
    ["DUPLICATE_RECOMMENDATION", 409],
    ["RECOMMENDATION_LIMIT", 409],
    ["SELF_RECOMMENDATION", 400],
  ])("DB 함수의 %s 거절은 %p로 알린다", async (message, status) => {
    service.query.maybeSingle
      .mockResolvedValueOnce({ data: { id: otherId }, error: null })
      .mockResolvedValueOnce({ data: bookRow, error: null });
    service.client.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message } });
    await expect(recommendations.createRecommendation({ ownerId: otherId, goodsNo: "108422348", memo: "메모" }, actor)).rejects.toMatchObject({ statusCode: status });
  });
  test("꽂기·돌려보내기는 검증한 계정 ID로 DB 함수를 한 번 부르고, 주인이 아니면 403이다", async () => {
    service.client.rpc.mockResolvedValue({ data: [], error: null });
    await recommendations.decideRecommendation("4", "shelve", actor);
    expect(service.client.rpc).toHaveBeenCalledTimes(1);
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_decide_recommendation", { p_recommendation_id: 4, p_owner_id: actor.id, p_action: "shelve" });
    service.client.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "NOT_SHELF_OWNER" } });
    await expect(recommendations.decideRecommendation("4", "return", actor)).rejects.toMatchObject({ statusCode: 403 });
    service.client.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "RECOMMENDATION_NOT_PENDING" } });
    await expect(recommendations.decideRecommendation("4", "shelve", actor)).rejects.toMatchObject({ statusCode: 409 });
  });
  test("추천 거두기·메모 수정이 RLS에 막히면 403이다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 4 }, error: null });
    member.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(recommendations.deleteRecommendation("4", "t")).rejects.toMatchObject({ statusCode: 403 });
    await expect(recommendations.updateMemo("4", { memo: "고친 메모" }, "t")).rejects.toMatchObject({ statusCode: 403 });
    await expect(recommendations.updateMemo("4", { memo: "" }, "t")).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("팔로우", () => {
  test("자기 책장은 팔로우할 수 없고, 팔로우하는 사람은 검증한 계정이다", async () => {
    service.query.maybeSingle.mockResolvedValueOnce({ data: { id: actor.id }, error: null });
    await expect(follows.follow({ ownerId: actor.id }, actor, "t")).rejects.toMatchObject({ statusCode: 400 });
    service.query.maybeSingle.mockResolvedValueOnce({ data: { id: otherId }, error: null });
    member.query.single.mockResolvedValue({ data: { id: 12 }, error: null });
    expect(await follows.follow({ ownerId: otherId, follower_id: otherId }, actor, "t")).toEqual({ followId: 12 });
    expect(member.query.insert).toHaveBeenCalledWith({ follower_id: actor.id, owner_id: otherId });
  });
  test("없는 회원·정지된 회원의 책장은 팔로우할 수 없다(404)", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(follows.follow({ ownerId: otherId }, actor, "t")).rejects.toMatchObject({ statusCode: 404, message: shelves.SHELF_NOT_FOUND });
    await expect(follows.follow({ ownerId: "bad" }, actor, "t")).rejects.toMatchObject({ statusCode: 404, message: shelves.SHELF_NOT_FOUND });
    expect(member.query.insert).not.toHaveBeenCalled();
  });
});

describe("책등 사진 제보(관리자 승인)", () => {
  const solid = (width: number, height: number) => Buffer.from(encode({ data: Buffer.alloc(width * height * 4, 120), width, height }, 80).data);
  const submission = { id: 2, book_id: 7, submitter_id: actor.id, image_path: "7/0b6f1f4e-2a57-4c1d-9b1e-5d0d6c3c1a2b.jpg", width_px: 60, height_px: 600, status: "pending", reject_reason: "", reviewed_by: null, reviewed_at: null, created_at: "", updated_at: "" };
  const admin = { ...actor, id: otherId, userType: "admin" as const };

  test.each([
    ["문자열", "not a buffer", 415],
    ["빈 파일", Buffer.alloc(0), 415],
    ["그림이 아닌 내용", Buffer.from("<script>alert(1)</script>"), 415],
    ["5MB 초과", Buffer.alloc(5 * 1024 * 1024 + 1), 413],
    ["가로로 넓은 사진", solid(400, 300), 400],
    ["너무 작은 사진", solid(20, 200), 400],
  ])("%s은(는) 저장하기 전에 거절한다", async (_name, body, status) => {
    await expect(spines.createSubmission("7", body, actor, "t")).rejects.toMatchObject({ statusCode: status });
    expect(storage.savePending).not.toHaveBeenCalled();
  });
  test("파일 이름은 서버가 정하고, 제보 행은 회원 토큰으로 넣는다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 7, has_spine: false }, error: null });
    member.query.single.mockResolvedValue({ data: submission, error: null });
    await spines.createSubmission("7", solid(60, 600), actor, "member-token");
    const [imagePath, , contentType] = storage.savePending.mock.calls[0];
    expect(imagePath).toMatch(/^7\/[0-9a-f-]{36}\.jpg$/);
    expect(contentType).toBe("image/jpeg");
    expect(getUserSupabase).toHaveBeenCalledWith("member-token");
    expect(member.query.insert).toHaveBeenCalledWith({ book_id: 7, submitter_id: actor.id, image_path: imagePath, width_px: 60, height_px: 600 });
  });
  test("이미 책등 사진이 있는 책은 409, RLS가 막으면 403이고 올려 둔 파일을 지운다", async () => {
    service.query.maybeSingle.mockResolvedValueOnce({ data: { id: 7, has_spine: true }, error: null });
    await expect(spines.createSubmission("7", solid(60, 600), actor, "t")).rejects.toMatchObject({ statusCode: 409 });
    expect(storage.savePending).not.toHaveBeenCalled();
    service.query.maybeSingle.mockResolvedValueOnce({ data: { id: 7, has_spine: false }, error: null });
    member.query.single.mockResolvedValue({ data: null, error: { code: "42501", message: "rls" } });
    await expect(spines.createSubmission("7", solid(60, 600), actor, "t")).rejects.toMatchObject({ statusCode: 403 });
    expect(storage.removePending).toHaveBeenCalledWith(storage.savePending.mock.calls[0][0]);
  });
  test("심사 중인 사진은 제보자와 관리자만 받고, 다른 회원에게는 없는 것처럼 답한다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: submission, error: null });
    storage.readPending.mockResolvedValue(new Uint8Array([1, 2, 3]));
    await expect(spines.readSubmissionImage("2", { ...actor, id: "33333333-3333-4333-8333-333333333333" })).rejects.toMatchObject({ statusCode: 404 });
    expect(storage.readPending).not.toHaveBeenCalled();
    expect(await spines.readSubmissionImage("2", actor)).toMatchObject({ contentType: "image/jpeg" });
    expect(await spines.readSubmissionImage("2", admin)).toMatchObject({ contentType: "image/jpeg" });
  });
  test("승인은 사진을 공개 보관소로 옮긴 뒤 검증한 관리자 ID로 DB 함수를 부르고, 실패하면 옮긴 사진을 지운다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: submission, error: null });
    storage.publish.mockResolvedValue("https://example.supabase.co/storage/v1/object/public/spines/" + submission.image_path);
    service.client.rpc.mockResolvedValue({ data: [{ ...bookRow, has_spine: true }], error: null });
    expect(await spines.approveSubmission("2", admin)).toMatchObject({ id: 7, hasSpine: true });
    expect(service.client.rpc).toHaveBeenCalledWith("chaekdeung_approve_spine_submission", {
      p_submission_id: 2,
      p_reviewer_id: admin.id,
      p_spine_url: "https://example.supabase.co/storage/v1/object/public/spines/" + submission.image_path,
    });
    expect(storage.unpublish).not.toHaveBeenCalled();
    service.client.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "REVIEWER_NOT_ADMIN" } });
    await expect(spines.approveSubmission("2", actor)).rejects.toMatchObject({ statusCode: 403 });
    expect(storage.unpublish).toHaveBeenCalledWith(submission.image_path);
  });
  test("상태 수정으로 승인을 우회할 수 없고, 이미 처리된 제보는 반려할 수 없다", async () => {
    await expect(spines.rejectSubmission("2", { status: "approved" }, admin)).rejects.toMatchObject({ statusCode: 400 });
    expect(service.query.update).not.toHaveBeenCalled();
    service.query.maybeSingle.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: submission, error: null });
    await expect(spines.rejectSubmission("2", { status: "rejected", reason: "책등이 아님" }, admin)).rejects.toMatchObject({ statusCode: 409 });
    expect(service.query.update).toHaveBeenCalledWith(expect.objectContaining({ status: "rejected", reject_reason: "책등이 아님", reviewed_by: admin.id }));
  });
});

describe("책 목록과 회원", () => {
  test("책 목록의 검색어에서 필터 문법 기호를 빼고 글자만 남긴다", async () => {
    await books.listBooks({ q: "한강),id.gt.0,or(title.ilike.*" });
    expect(service.query.or).toHaveBeenCalledWith("title.ilike.*한강 id gt 0 or title ilike*,author.ilike.*한강 id gt 0 or title ilike*");
    await expect(books.listBooks({ limit: "1000" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(books.listBooks({ sort: "id;drop" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(books.listBooks({ offset: "-1" })).rejects.toMatchObject({ statusCode: 400 });
  });
  test("책 정보 수정은 정해진 항목만 회원 토큰으로 보내고, 관리자가 아니면(0행) 403이다", async () => {
    service.query.maybeSingle.mockResolvedValue({ data: { id: 7 }, error: null });
    member.query.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(books.updateBook("7", { title: "새 제목", cover_url: "https://evil.example/x.png", has_spine: true }, "t")).rejects.toMatchObject({ statusCode: 403 });
    expect(member.query.update).toHaveBeenCalledWith({ title: "새 제목" });
    await expect(books.updateBook("7", { color: "red" }, "t")).rejects.toMatchObject({ statusCode: 400 });
    await expect(books.deleteBook("7", "t")).rejects.toMatchObject({ statusCode: 403 });
  });
  test("프로필 수정으로 역할·정지 여부를 바꿀 수 없다", async () => {
    member.query.maybeSingle.mockResolvedValue({ data: { id: actor.id, name: "새 이름", user_type: "user", is_active: true }, error: null });
    await users.updateProfile(actor.id, { name: "새 이름", userType: "admin", user_type: "admin", is_active: false }, "t");
    expect(member.query.update).toHaveBeenCalledWith({ name: "새 이름" });
    await expect(users.updateProfile(actor.id, { userType: "admin" }, "t")).rejects.toMatchObject({ statusCode: 400 });
  });
  test("역할·정지 변경은 정해진 값만 받고, 마지막 관리자 보호는 409로 알린다", async () => {
    await expect(users.changeUserType(actor.id, { userType: "owner" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(users.setUserActive(actor.id, { isActive: "no" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(users.setUserActive("not-a-uuid", { isActive: false })).rejects.toMatchObject({ statusCode: 400 });
    service.client.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "LAST_ADMIN" } });
    await expect(users.setUserActive(actor.id, { isActive: false })).rejects.toMatchObject({ statusCode: 409 });
    await expect(users.changeUserType(actor.id, { userType: "user" })).rejects.toMatchObject({ statusCode: 409 });
  });
});
