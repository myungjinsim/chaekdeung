jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/books.service");
jest.mock("../src/services/shelf.service");
jest.mock("../src/services/reviews.service");
jest.mock("../src/services/follows.service");
jest.mock("../src/services/recommendations.service");
jest.mock("../src/services/spineSubmissions.service");
jest.mock("../src/services/users.service");
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";
import * as books from "../src/services/books.service";
import * as recommendations from "../src/services/recommendations.service";
import * as reviews from "../src/services/reviews.service";
import * as shelf from "../src/services/shelf.service";
import * as spines from "../src/services/spineSubmissions.service";
import * as users from "../src/services/users.service";
import type { ProfileRow } from "../src/types/database.types";
import HttpError from "../src/utils/httpError";

const profile: ProfileRow = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "user@example.test",
  name: "회원",
  avatar: "",
  provider: "email",
  user_type: "user",
  is_active: true,
  shelf_visibility: "public",
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};
const profileQuery = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), maybeSingle: jest.fn() };
const client = { auth: { getUser: jest.fn() }, from: jest.fn(() => profileQuery) };
let app: ReturnType<typeof createApp>;
const as = (userType: "user" | "admin", extra: Partial<ProfileRow> = {}) =>
  profileQuery.maybeSingle.mockResolvedValue({ data: { ...profile, user_type: userType, ...extra }, error: null });
type Method = "get" | "post" | "put" | "delete";
const call = (method: string, url: string) => request(app)[method as Method](url);

beforeEach(() => {
  jest.clearAllMocks();
  app = createApp(); // 요청 횟수 제한의 기록도 테스트마다 새로 시작합니다.
  jest.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);
  client.auth.getUser.mockResolvedValue({ data: { user: { id: profile.id } }, error: null });
  as("user");
});

// 비회원: 책·감상평·공개 책장·인기 TOP 읽기만
const publicRoutes = [
  "/health",
  "/api/books",
  "/api/books/popular",
  "/api/books/7",
  "/api/reviews?bookId=7",
  "/api/reviews/popular",
  "/api/shelves/random",
  "/api/shelves/NWRH4A2A",
];
test.each(publicRoutes)("비회원도 %s 를 읽을 수 있다(토큰 검증 없이)", async (url) => {
  expect((await request(app).get(url)).status).toBe(200);
  expect(client.auth.getUser).not.toHaveBeenCalled();
});

// 회원 전용: 로그인하지 않으면 401
const memberRoutes: [string, string][] = [
  ["get", "/api/auth/me"],
  ["get", "/api/books/search?q=책"],
  ["put", "/api/books/7"],
  ["delete", "/api/books/7"],
  ["get", "/api/shelf"],
  ["post", "/api/shelf"],
  ["put", "/api/shelf/3"],
  ["delete", "/api/shelf/3"],
  ["get", "/api/shelf/code"],
  ["post", "/api/shelf/code/rotate"],
  ["put", "/api/shelf/visibility"],
  ["get", "/api/reviews/liked"],
  ["post", "/api/reviews"],
  ["put", "/api/reviews/5"],
  ["delete", "/api/reviews/5"],
  ["post", "/api/reviews/5/like"],
  ["delete", "/api/reviews/5/like"],
  ["get", "/api/follows"],
  ["post", "/api/follows"],
  ["delete", "/api/follows/2"],
  ["post", "/api/recommendations"],
  ["get", "/api/recommendations/received"],
  ["get", "/api/recommendations/sent"],
  ["post", "/api/recommendations/4/shelve"],
  ["post", "/api/recommendations/4/return"],
  ["delete", "/api/recommendations/4"],
  ["post", "/api/spine-submissions?bookId=7"],
  ["get", "/api/spine-submissions/mine"],
  ["get", "/api/spine-submissions/2/image"],
  ["delete", "/api/spine-submissions/2"],
  ["put", "/api/users/profile"],
  ["delete", "/api/users/account"],
];
test.each(memberRoutes)("비회원의 %s %s 요청은 401이고 서비스에 닿지 않는다", async (method, url) => {
  const result = await call(method, url);
  expect(result.status).toBe(401);
  expect(getSupabase).not.toHaveBeenCalled();
});
test.each(memberRoutes)("회원의 %s %s 요청은 서비스로 전달된다", async (method, url) => {
  jest.mocked(spines.readSubmissionImage).mockResolvedValue({ bytes: new Uint8Array([1]), contentType: "image/png" });
  const result = await call(method, url).set("Authorization", "Bearer member-token").send({});
  expect([200, 201, 204]).toContain(result.status);
});

// 관리자 전용: 회원은 403
const adminRoutes: [string, string][] = [
  ["get", "/api/users/all"],
  ["put", `/api/users/${profile.id}/type`],
  ["put", `/api/users/${profile.id}/active`],
  ["get", "/api/recommendations"],
  ["put", "/api/recommendations/4"],
  ["get", "/api/spine-submissions"],
  ["post", "/api/spine-submissions/2/approve"],
  ["put", "/api/spine-submissions/2"],
];
test.each(adminRoutes)("비회원의 %s %s 요청은 401", async (method, url) => {
  expect((await call(method, url)).status).toBe(401);
});
test.each(adminRoutes)("일반 회원의 %s %s 요청은 403이고 서비스에 닿지 않는다", async (method, url) => {
  const result = await call(method, url).set("Authorization", "Bearer member-token").send({});
  expect(result.status).toBe(403);
  for (const mock of [users.getAllUsers, users.changeUserType, users.setUserActive, recommendations.listAllRecommendations, recommendations.updateMemo, spines.listSubmissions, spines.approveSubmission, spines.rejectSubmission])
    expect(mock).not.toHaveBeenCalled();
});
test.each(adminRoutes)("관리자의 %s %s 요청은 서비스로 전달된다", async (method, url) => {
  as("admin");
  const result = await call(method, url).set("Authorization", "Bearer admin-token").send({});
  expect([200, 201, 204]).toContain(result.status);
});

test("유효하지 않은 토큰은 401, 정지된 계정은 403, 인증 서버 장애는 503이다", async () => {
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 401, message: "bad jwt" } });
  expect((await request(app).get("/api/shelf").set("Authorization", "Bearer forged")).status).toBe(401);
  as("user", { is_active: false });
  expect((await request(app).get("/api/shelf").set("Authorization", "Bearer suspended")).status).toBe(403);
  as("user");
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 500, message: "down" } });
  expect((await request(app).get("/api/shelf").set("Authorization", "Bearer any")).status).toBe(503);
  expect(shelf.listMyShelf).not.toHaveBeenCalled();
});

test("회원의 쓰기 요청은 요청 본문의 ID가 아니라 검증한 계정과 토큰을 서비스에 넘긴다", async () => {
  const forged = { user_id: "99999999-9999-4999-8999-999999999999", bookId: 7 };
  await request(app).post("/api/shelf").set("Authorization", "Bearer member-token").send(forged);
  expect(shelf.addToShelf).toHaveBeenCalledWith(forged, expect.objectContaining({ id: profile.id }), "member-token");
  await request(app).post("/api/reviews").set("Authorization", "Bearer member-token").send(forged);
  expect(reviews.createReview).toHaveBeenCalledWith(forged, expect.objectContaining({ id: profile.id }), "member-token");
  await request(app).post("/api/recommendations/4/shelve").set("Authorization", "Bearer member-token").send({ owner_id: forged.user_id });
  expect(recommendations.decideRecommendation).toHaveBeenCalledWith("4", "shelve", expect.objectContaining({ id: profile.id }));
  as("admin");
  await request(app).post("/api/spine-submissions/2/approve").set("Authorization", "Bearer admin-token").send({ reviewer: forged.user_id });
  expect(spines.approveSubmission).toHaveBeenCalledWith("2", expect.objectContaining({ id: profile.id, userType: "admin" }));
});

test("남의 책장은 비회원에게 그대로, 로그인한 회원에게는 '보는 사람'과 함께 전달된다", async () => {
  await request(app).get("/api/shelves/NWRH4A2A");
  expect(shelf.getSharedShelf).toHaveBeenLastCalledWith("NWRH4A2A", undefined);
  await request(app).get("/api/shelves/NWRH4A2A").set("Authorization", "Bearer member-token");
  expect(shelf.getSharedShelf).toHaveBeenLastCalledWith("NWRH4A2A", expect.objectContaining({ id: profile.id }));
  await request(app).get("/api/shelves/random?exclude=NWRH4A2A");
  expect(shelf.getRandomShelf).toHaveBeenLastCalledWith("NWRH4A2A", undefined);
  // 토큰을 보냈는데 유효하지 않으면 비회원으로 넘기지 않고 401로 알린다
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 401, message: "bad jwt" } });
  expect((await request(app).get("/api/shelves/NWRH4A2A").set("Authorization", "Bearer forged")).status).toBe(401);
});

test("책장 코드 입력은 횟수를 제한하고, 틀린 코드의 응답은 모두 같다", async () => {
  jest.mocked(shelf.getSharedShelf).mockRejectedValue(new HttpError(404, "이 코드로 열 수 있는 책장이 없습니다."));
  const bodies = new Set<string>();
  for (let attempt = 0; attempt < 30; attempt++) {
    const result = await request(app).get(`/api/shelves/${attempt % 2 ? "ZZZZZZZZ" : "bad-code"}`);
    expect(result.status).toBe(404);
    bodies.add(JSON.stringify(result.body));
  }
  expect(bodies.size).toBe(1);
  const blocked = await request(app).get("/api/shelves/NWRH4A2A");
  expect(blocked.status).toBe(429);
  expect(blocked.headers["retry-after"]).toBeDefined();
  expect(shelf.getSharedShelf).toHaveBeenCalledTimes(30);
});

test("예스24 검색은 회원 한 명이 1분에 20번까지만 할 수 있다", async () => {
  jest.mocked(books.searchYes24).mockResolvedValue([]);
  for (let attempt = 0; attempt < 20; attempt++)
    expect((await request(app).get("/api/books/search?q=책").set("Authorization", "Bearer member-token")).status).toBe(200);
  expect((await request(app).get("/api/books/search?q=책").set("Authorization", "Bearer member-token")).status).toBe(429);
  expect(books.searchYes24).toHaveBeenCalledTimes(20);
});

test("책등 사진은 그림 형식의 본문만 받아 넘기고, 5MB를 넘으면 본문을 읽는 단계에서 거절한다", async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  await request(app).post("/api/spine-submissions?bookId=7").set("Authorization", "Bearer member-token").set("Content-Type", "image/png").send(png);
  expect(jest.mocked(spines.createSubmission).mock.calls[0][0]).toBe("7");
  expect(Buffer.isBuffer(jest.mocked(spines.createSubmission).mock.calls[0][1])).toBe(true);
  // 그림이 아닌 형식으로 보내면 본문이 버퍼로 전달되지 않는다(서비스가 415로 거절)
  await request(app).post("/api/spine-submissions?bookId=7").set("Authorization", "Bearer member-token").set("Content-Type", "text/html").send("<script>1</script>");
  expect(Buffer.isBuffer(jest.mocked(spines.createSubmission).mock.calls[1][1])).toBe(false);
  const tooBig = await request(app)
    .post("/api/spine-submissions?bookId=7")
    .set("Authorization", "Bearer member-token")
    .set("Content-Type", "image/png")
    .send(Buffer.alloc(5 * 1024 * 1024 + 10));
  expect(tooBig.status).toBe(413);
  expect(tooBig.body.message).toMatch(/5MB/);
  expect(spines.createSubmission).toHaveBeenCalledTimes(2);
});

test("오류 응답은 정해진 모양이고, 예상하지 못한 오류의 내부 내용은 내보내지 않는다", async () => {
  jest.mocked(books.getBookById).mockRejectedValueOnce(new HttpError(404, "책을 찾을 수 없습니다."));
  const missing = await request(app).get("/api/books/99");
  expect(missing.status).toBe(404);
  expect(missing.body).toEqual({ success: false, message: "책을 찾을 수 없습니다.", error: { message: "책을 찾을 수 없습니다." } });
  const logged = jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.mocked(books.getBookById).mockRejectedValueOnce(new Error('relation "secret_table" does not exist at /srv/app/x.ts'));
  const broken = await request(app).get("/api/books/1");
  expect(broken.status).toBe(500);
  expect(JSON.stringify(broken.body)).not.toMatch(/secret_table|\/srv\/app/);
  expect(logged).toHaveBeenCalled();
  logged.mockRestore();
  expect((await request(app).get("/api/nothing-here")).status).toBe(404);
  const badJson = await request(app).post("/api/shelf").set("Authorization", "Bearer member-token").set("Content-Type", "application/json").send("{not json");
  expect(badJson.status).toBe(400);
});

test("허용한 화면 주소에만 CORS를 열고, 응답에 기본 보호 헤더를 붙인다", async () => {
  const allowed = await request(app).get("/api/books").set("Origin", "http://localhost:5173");
  expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  expect(allowed.headers["x-content-type-options"]).toBe("nosniff");
  expect(allowed.headers["x-powered-by"]).toBeUndefined();
  const other = await request(app).get("/api/books").set("Origin", "https://evil.example");
  expect(other.headers["access-control-allow-origin"]).toBeUndefined();
});
