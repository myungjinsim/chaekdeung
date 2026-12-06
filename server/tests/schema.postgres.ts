import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { test, before, beforeEach, after } from "node:test";

// supabase/schema.sql과 seed.sql을 실제 PostgreSQL(PGlite)에 실행해
// 표의 제약, RLS 정책, 승인 트랜잭션(추천 꽂기 · 책등 사진 승인)을 확인합니다.
const schema = readFileSync(path.join(__dirname, "../../supabase/schema.sql"), "utf8");
const seed = readFileSync(path.join(__dirname, "../../supabase/seed.sql"), "utf8");
const adminId = "11111111-1111-4111-8111-111111111111";
const memberA = "22222222-2222-4222-8222-222222222222";
const memberB = "33333333-3333-4333-8333-333333333333";
const memberC = "44444444-4444-4444-8444-444444444444";
// Supabase가 미리 만들어 두는 역할과 auth 스키마를 흉내 냅니다.
const authBootstrap = `create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,raw_app_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;`;
let db: PGlite;
let bookId: number; // 책등 사진이 있는 책
let spinelessId: number; // 책등 사진이 없는 책

before(async () => {
  db = new PGlite();
  await db.exec(authBootstrap);
  await db.exec(schema);
});
beforeEach(async () => {
  await db.exec(
    `reset role; select set_config('request.jwt.claims', '', false);
     drop function if exists public.fail_now() cascade;
     truncate auth.users, public.profiles, public.books restart identity cascade;`,
  );
  await db.exec(seed);
  await db.query(
    `insert into auth.users values
      ($1,'admin@example.test','{"name":"관리자","user_type":"admin"}','{"provider":"email"}'),
      ($2,'a@example.test','{"name":"회원A"}','{"provider":"email"}'),
      ($3,'b@example.test','{"name":"회원B"}','{"provider":"google"}'),
      ($4,null,'{}','{"provider":"custom:naver"}')`,
    [adminId, memberA, memberB, memberC],
  );
  await db.query("update public.profiles set user_type='admin' where id=$1", [adminId]);
  bookId = (await db.query<{ id: number }>("select id from public.books where has_spine order by id limit 1")).rows[0].id;
  spinelessId = (await db.query<{ id: number }>("select id from public.books where not has_spine order by id limit 1")).rows[0].id;
});
after(async () => {
  await db?.close();
});

// Supabase는 요청 토큰의 sub를 request.jwt.claims로 전달하고 anon/authenticated 역할로 실행합니다.
async function actAs(sub: string | null) {
  await db.exec("reset role");
  if (sub === null) {
    await db.query("select set_config('request.jwt.claims', '', false)");
    await db.exec("set role anon");
    return;
  }
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub, role: "authenticated" })]);
  await db.exec("set role authenticated");
}
const asService = () => db.exec("reset role; set role service_role");
const rowsOf = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const affected = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).affectedRows;
async function shelve(userId: string, book = bookId, status = "to_read") {
  await db.exec("reset role");
  return (
    await rowsOf<{ id: number }>("insert into public.shelf_items(user_id,book_id,status) values ($1,$2,$3) returning id", [userId, book, status])
  )[0].id;
}
type ShelfView = {
  owner_id: string;
  owner_name: string;
  follower_count: number;
  viewer_follow_id: number | null;
  items: { book: { id: number }; review: { body: string } | null; recommended_by_name: string | null }[];
  recommendations: { recommender_name: string; memo: string | null; mine: boolean }[];
};
// 서버가 부르는 "남의 책장 보기" 함수
const shelfView = async (ownerId: string, viewer: string | null = null) =>
  (await rowsOf<{ shelf: ShelfView | null }>("select public.chaekdeung_shelf_view($1,$2) as shelf", [ownerId, viewer]))[0].shelf;

// ---------------------------------------------------------------------------
// 가입·프로필·시드
// ---------------------------------------------------------------------------
test("가입하면 프로필이 만들어지고, 가입 정보로는 관리자가 될 수 없다", async () => {
  const id = "55555555-5555-4555-8555-555555555555";
  await db.query(
    `insert into auth.users values ($1,'injected@example.test','{"name":"가짜 관리자","user_type":"admin","userType":"admin"}','{"provider":"email"}')`,
    [id],
  );
  const [profile] = await rowsOf<{ user_type: string; name: string; is_active: boolean }>("select * from public.profiles where id=$1", [id]);
  assert.equal(profile.user_type, "user");
  assert.equal(profile.name, "가짜 관리자");
  assert.equal(profile.is_active, true);
});
test("이메일·이름이 없는 네이버 계정도 같은 프로필 표의 한 행이 된다", async () => {
  const [profile] = await rowsOf<{ email: string; name: string; provider: string }>("select * from public.profiles where id=$1", [memberC]);
  assert.deepEqual([profile.email, profile.name, profile.provider], ["", "독자", "custom:naver"]);
});
test("스키마와 시드를 다시 실행해도 기존 데이터와 관리자 역할이 그대로다", async () => {
  await db.query("update public.books set title='보존할 제목' where id=$1", [bookId]);
  const before = (await rowsOf<{ n: number }>("select count(*)::int as n from public.books"))[0].n;
  await db.exec(schema);
  await db.exec(seed);
  assert.equal((await rowsOf<{ n: number }>("select count(*)::int as n from public.books"))[0].n, before);
  assert.equal((await rowsOf<{ title: string }>("select title from public.books where id=$1", [bookId]))[0].title, "보존할 제목");
  assert.equal((await rowsOf<{ user_type: string }>("select user_type from public.profiles where id=$1", [adminId]))[0].user_type, "admin");
});
test("시드의 책은 예스24 이미지 주소만 가지고, 다른 주소는 DB가 거절한다", async () => {
  assert.ok((await rowsOf("select 1 from public.books")).length >= 30);
  await assert.rejects(db.query("update public.books set cover_url='https://evil.example/x.png' where id=$1", [bookId]), { code: "23514" });
  await assert.rejects(db.query("update public.books set spine_url='javascript:alert(1)' where id=$1", [bookId]), { code: "23514" });
  await assert.rejects(db.query("update public.books set color='red' where id=$1", [bookId]), { code: "23514" });
});

// ---------------------------------------------------------------------------
// 권한 세 단계: 비회원 / 회원 / 관리자
// ---------------------------------------------------------------------------
test("RLS: 비회원은 책·감상평·책장을 읽기만 하고 아무것도 쓸 수 없다", async () => {
  await shelve(memberA);
  await db.query("insert into public.reviews(user_id,book_id,body) values ($1,$2,'좋았다')", [memberA, bookId]);
  await actAs(null);
  assert.ok((await rowsOf("select * from public.books")).length > 0);
  assert.equal((await rowsOf("select * from public.reviews")).length, 1);
  assert.equal((await rowsOf("select * from public.shelf_items")).length, 1);
  for (const table of ["profiles", "review_likes", "shelf_follows", "recommendations", "spine_submissions"])
    await assert.rejects(db.query(`select * from public.${table}`), { code: "42501" }, table);
  await assert.rejects(db.query("insert into public.shelf_items(user_id,book_id) values ($1,$2)", [memberA, bookId]), { code: "42501" });
  await assert.rejects(db.query("insert into public.reviews(user_id,book_id,body) values ($1,$2,'x')", [memberA, bookId]), { code: "42501" });
  await assert.rejects(db.query("update public.books set title='x' where id=$1", [bookId]), { code: "42501" });
  await assert.rejects(db.query("delete from public.reviews"), { code: "42501" });
});
test("RLS: 책장은 누구나 읽는다(비회원·다른 회원·주인·관리자)", async () => {
  await shelve(memberA);
  for (const viewer of [null, memberB, memberA, adminId]) {
    await actAs(viewer);
    assert.equal((await rowsOf("select * from public.shelf_items")).length, 1, String(viewer));
  }
});
test("RLS: 회원은 자기 이름으로만 꽂고, 남의 책장 항목은 바꾸거나 뺄 수 없다", async () => {
  await actAs(memberA);
  const [mine] = await rowsOf<{ id: number; user_id: string; status: string; finished_at: string | null }>(
    "insert into public.shelf_items(book_id) values ($1) returning *",
    [bookId],
  );
  assert.equal(mine.user_id, memberA);
  assert.equal(mine.status, "to_read");
  assert.equal(mine.finished_at, null);
  await assert.rejects(db.query("insert into public.shelf_items(user_id,book_id) values ($1,$2)", [memberB, bookId]), { code: "42501" });
  await assert.rejects(db.query("insert into public.shelf_items(book_id) values ($1)", [bookId]), { code: "23505" });
  await actAs(memberB);
  assert.equal(await affected("update public.shelf_items set status='done' where id=$1", [mine.id]), 0);
  assert.equal(await affected("delete from public.shelf_items where id=$1", [mine.id]), 0);
  await actAs(memberA);
  assert.equal(await affected("update public.shelf_items set status='done' where id=$1", [mine.id]), 1);
  await actAs(adminId);
  assert.equal(await affected("delete from public.shelf_items where id=$1", [mine.id]), 1);
});
test("다 읽은 날은 DB가 정하고, 회원은 그 열과 소유자 열을 직접 바꿀 수 없다", async () => {
  const id = await shelve(memberA);
  await actAs(memberA);
  await db.query("update public.shelf_items set status='done' where id=$1", [id]);
  const [done] = await rowsOf<{ finished_at: string | null }>("select finished_at from public.shelf_items where id=$1", [id]);
  assert.ok(done.finished_at);
  await assert.rejects(db.query("update public.shelf_items set finished_at='2000-01-01' where id=$1", [id]), { code: "42501" });
  await assert.rejects(db.query("update public.shelf_items set user_id=$1 where id=$2", [memberB, id]), { code: "42501" });
  await db.query("update public.shelf_items set status='reading' where id=$1", [id]);
  assert.equal((await rowsOf<{ finished_at: string | null }>("select finished_at from public.shelf_items where id=$1", [id]))[0].finished_at, null);
});
test("다 읽은 책으로 꽂으면 다 읽은 날이 지금으로 들어가고, 지난 날짜는 서버 열쇠로만 정할 수 있다", async () => {
  await actAs(memberA);
  const [item] = await rowsOf<{ finished_at: string | null }>(
    "insert into public.shelf_items(book_id, status) values ($1, 'done') returning finished_at",
    [bookId],
  );
  assert.ok(item.finished_at);
  // 회원은 다 읽은 날 열에 값을 넣을 권한이 없다.
  await assert.rejects(
    db.query("insert into public.shelf_items(book_id, status, finished_at) values ($1, 'done', '2000-01-01')", [bookId]),
    { code: "42501" },
  );
  await asService();
  await db.query("delete from public.shelf_items");
  const [seeded] = await rowsOf<{ year: number }>(
    "insert into public.shelf_items(user_id, book_id, status, finished_at) values ($1, $2, 'done', '2025-03-01') returning extract(year from finished_at)::int as year",
    [memberA, bookId],
  );
  assert.equal(seeded.year, 2025);
});
test("새로 꽂는 책은 책장의 맨 끝에 놓이고, 회원은 꽂을 때 순서 값을 직접 넣을 수 없다", async () => {
  const [first, second, third] = (await rowsOf<{ id: number }>("select id from public.books order by id limit 3")).map((row) => row.id);
  await actAs(memberA);
  const positions: number[] = [];
  for (const book of [first, second, third])
    positions.push((await rowsOf<{ position: number }>("insert into public.shelf_items(book_id) values ($1) returning position", [book]))[0].position);
  assert.deepEqual(positions, [1, 2, 3]);
  // 순서는 책장마다 따로 셉니다.
  await actAs(memberB);
  assert.equal((await rowsOf<{ position: number }>("insert into public.shelf_items(book_id) values ($1) returning position", [first]))[0].position, 1);
  await assert.rejects(db.query("insert into public.shelf_items(book_id, position) values ($1, 1)", [second]), { code: "42501" });
});
test("책 순서 바꾸기: 본인이 한 번에 저장하고, 남의 책장에서도 그 순서로 보인다", async () => {
  const books = (await rowsOf<{ id: number }>("select id from public.books order by id limit 3")).map((row) => row.id);
  const [one, two, three] = [await shelve(memberA, books[0]), await shelve(memberA, books[1]), await shelve(memberA, books[2], "done")];
  await actAs(memberA);
  const [moved] = await rowsOf<{ moved: number }>("select public.chaekdeung_reorder_shelf($1) as moved", [[three, one, two]]);
  assert.equal(moved.moved, 3);
  assert.deepEqual(
    (await rowsOf<{ id: number }>("select id from public.shelf_items where user_id=$1 order by position", [memberA])).map((row) => row.id),
    [three, one, two],
  );
  // 순서를 바꿔도 다 읽은 날은 그대로다.
  assert.ok((await rowsOf<{ finished_at: string | null }>("select finished_at from public.shelf_items where id=$1", [three]))[0].finished_at);
  // 책장 주인이 정한 순서가 남에게 보이는 순서다(남의 책장 보기, 팔로우한 책장).
  await asService();
  assert.deepEqual((await shelfView(memberA, null))!.items.map((item) => item.book.id), [books[2], books[0], books[1]]);
  await db.query("insert into public.shelf_follows(follower_id, owner_id) values ($1,$2)", [memberB, memberA]);
  const [{ shelves }] = await rowsOf<{ shelves: { items: { book: { id: number } }[] }[] }>(
    "select public.chaekdeung_followed_shelves($1) as shelves",
    [memberB],
  );
  assert.deepEqual(shelves[0].items.map((item) => item.book.id), [books[2], books[0], books[1]]);
  // 그 뒤에 꽂는 책은 다시 맨 끝이다.
  const extra = (await rowsOf<{ id: number }>("select id from public.books order by id offset 3 limit 1"))[0].id;
  await actAs(memberA);
  assert.equal((await rowsOf<{ position: number }>("insert into public.shelf_items(book_id) values ($1) returning position", [extra]))[0].position, 4);
});
test("책 순서 바꾸기: 남의 책은 옮길 수 없고, 목록이 책장과 맞지 않으면 아무것도 바뀌지 않는다", async () => {
  const books = (await rowsOf<{ id: number }>("select id from public.books order by id limit 2")).map((row) => row.id);
  const [one, two] = [await shelve(memberA, books[0]), await shelve(memberA, books[1])];
  const theirs = await shelve(memberB, books[0]);
  const orderOfA = async () =>
    (await rowsOf<{ id: number }>("select id from public.shelf_items where user_id=$1 order by position", [memberA])).map((row) => row.id);
  // 다른 회원(관리자 포함)이 남의 책장 순서를 바꾸려 하면 거절한다.
  for (const stranger of [memberB, adminId]) {
    await actAs(stranger);
    await assert.rejects(db.query("select public.chaekdeung_reorder_shelf($1)", [[two, one]]), /NOT_OWN_SHELF_ITEM/);
  }
  // 내 것에 남의 책을 섞어 보내도 거절한다.
  await actAs(memberA);
  await assert.rejects(db.query("select public.chaekdeung_reorder_shelf($1)", [[two, one, theirs]]), /NOT_OWN_SHELF_ITEM/);
  // 빠진 책, 같은 책 두 번, 없는 번호는 책장과 맞지 않는 목록이다.
  for (const list of [[two], [two, two], [two, one, 999999]])
    await assert.rejects(db.query("select public.chaekdeung_reorder_shelf($1)", [list]), /SHELF_ORDER_MISMATCH/);
  // 비회원은 함수를 부를 수 없다.
  await actAs(null);
  await assert.rejects(db.query("select public.chaekdeung_reorder_shelf($1)", [[two, one]]), { code: "42501" });
  await asService();
  assert.deepEqual(await orderOfA(), [one, two]);
  // 회원이 표를 직접 고치려 해도 남의 행은 RLS가 막아 0행이다.
  await actAs(memberB);
  assert.equal(await affected("update public.shelf_items set position = 9 where id = $1", [one]), 0);
});
test("남의 책장에서 발견해 꽂은 책은 발견한 곳이 남고, 그 주인이 탈퇴해도 책과 기록이 그대로다", async () => {
  await shelve(memberA);
  await actAs(memberB);
  const [item] = await rowsOf<{ id: number; found_from: string }>(
    "insert into public.shelf_items(book_id,found_from,found_from_name) values ($1,$2,'회원A') returning *",
    [bookId, memberA],
  );
  assert.equal(item.found_from, memberA);
  await assert.rejects(
    db.query("insert into public.shelf_items(book_id,found_from,found_from_name) values ($1,$2,'나')", [spinelessId, memberB]),
    { code: "23514" },
    "내 책장에서 발견했다고 적을 수 없다",
  );
  await assert.rejects(db.query("update public.shelf_items set found_from_name='고침' where id=$1", [item.id]), { code: "42501" });
  await db.exec("reset role");
  await db.query("delete from auth.users where id=$1", [memberA]);
  const [kept] = await rowsOf<{ found_from: string | null; found_from_name: string }>("select * from public.shelf_items where id=$1", [item.id]);
  assert.deepEqual([kept.found_from, kept.found_from_name], [null, "회원A"]);
});
test("RLS: 감상평은 내 책장에 꽂은 책에만 쓰고, 남의 감상평은 고치거나 지울 수 없다(관리자는 가능)", async () => {
  await actAs(memberA);
  await assert.rejects(db.query("insert into public.reviews(book_id,body) values ($1,'꽂지 않은 책')", [bookId]), { code: "23503" });
  await shelve(memberA);
  await actAs(memberA);
  const [review] = await rowsOf<{ id: number; user_id: string }>("insert into public.reviews(book_id,body,rating) values ($1,'내 감상',5) returning *", [bookId]);
  assert.equal(review.user_id, memberA);
  await assert.rejects(db.query("insert into public.reviews(book_id,body) values ($1,'두 번째')", [bookId]), { code: "23505" });
  await assert.rejects(db.query("update public.reviews set like_count=999 where id=$1", [review.id]), { code: "42501" });
  await assert.rejects(db.query("update public.reviews set rating=9 where id=$1", [review.id]), { code: "23514" });
  await actAs(memberB);
  assert.equal(await affected("update public.reviews set body='B가 고침' where id=$1", [review.id]), 0);
  assert.equal(await affected("delete from public.reviews where id=$1", [review.id]), 0);
  await assert.rejects(db.query("insert into public.reviews(user_id,book_id,body) values ($1,$2,'사칭')", [memberA, bookId]), { code: "42501" });
  await actAs(adminId);
  assert.equal(await affected("update public.reviews set body='관리자가 고침' where id=$1", [review.id]), 1);
  assert.equal(await affected("delete from public.reviews where id=$1", [review.id]), 1);
});
test("책장에서 책을 빼면 그 책의 감상평과 좋아요도 함께 지워진다", async () => {
  const itemId = await shelve(memberA);
  const [review] = await rowsOf<{ id: number }>("insert into public.reviews(user_id,book_id,body) values ($1,$2,'감상') returning id", [memberA, bookId]);
  await db.query("insert into public.review_likes(review_id,user_id) values ($1,$2)", [review.id, memberB]);
  await actAs(memberA);
  await db.query("delete from public.shelf_items where id=$1", [itemId]);
  await db.exec("reset role");
  assert.equal((await rowsOf("select 1 from public.reviews")).length, 0);
  assert.equal((await rowsOf("select 1 from public.review_likes")).length, 0);
});
test("좋아요: 한 감상평에 한 번만, 자기 글에는 불가, 수는 DB가 맞춘다", async () => {
  await shelve(memberA);
  const [review] = await rowsOf<{ id: number }>("insert into public.reviews(user_id,book_id,body) values ($1,$2,'감상') returning id", [memberA, bookId]);
  const count = async () => (await rowsOf<{ like_count: number }>("select like_count from public.reviews where id=$1", [review.id]))[0].like_count;
  await actAs(memberA);
  await assert.rejects(db.query("insert into public.review_likes(review_id) values ($1)", [review.id]), { code: "42501" });
  await actAs(memberB);
  await db.query("insert into public.review_likes(review_id) values ($1)", [review.id]);
  await assert.rejects(db.query("insert into public.review_likes(review_id) values ($1)", [review.id]), { code: "23505" });
  await assert.rejects(db.query("insert into public.review_likes(review_id,user_id) values ($1,$2)", [review.id, memberC]), { code: "42501" });
  assert.equal(await count(), 1);
  await actAs(memberC);
  await db.query("insert into public.review_likes(review_id) values ($1)", [review.id]);
  assert.equal(await count(), 2);
  assert.equal((await rowsOf("select * from public.review_likes")).length, 1, "남이 누른 좋아요는 보이지 않는다");
  assert.equal(await affected("delete from public.review_likes where user_id=$1", [memberB]), 0);
  await actAs(memberB);
  assert.equal(await affected("delete from public.review_likes where review_id=$1", [review.id]), 1);
  assert.equal(await count(), 1);
});
test("RLS: 책 정보는 관리자만 고치고 지우며, 회원은 새 책을 직접 넣을 수 없다", async () => {
  await actAs(memberA);
  assert.equal(await affected("update public.books set title='회원이 고침' where id=$1", [bookId]), 0);
  assert.equal(await affected("delete from public.books where id=$1", [bookId]), 0);
  await assert.rejects(db.query("insert into public.books(yes24_goods_no,title) values (999,'지어낸 책')"), { code: "42501" });
  await actAs(adminId);
  assert.equal(await affected("update public.books set title='관리자가 고침' where id=$1", [bookId]), 1);
  await assert.rejects(db.query("update public.books set spine_url='https://image.yes24.com/goods/1/SIDE/XL' where id=$1", [bookId]), { code: "42501" });
  assert.equal(await affected("delete from public.books where id=$1", [bookId]), 1);
});
test("RLS: 프로필은 본인 것만 읽고 이름만 고칠 수 있으며 역할·정지 여부는 바꿀 수 없다", async () => {
  await actAs(memberA);
  assert.equal((await rowsOf("select * from public.profiles")).length, 1);
  assert.equal(await affected("update public.profiles set name='새 이름' where id=$1", [memberA]), 1);
  assert.equal(await affected("update public.profiles set name='남의 이름' where id=$1", [memberB]), 0);
  for (const column of ["user_type='admin'", "is_active=true", "email='x@example.test'"])
    await assert.rejects(db.query(`update public.profiles set ${column} where id=$1`, [memberA]), { code: "42501" }, column);
  await actAs(adminId);
  assert.equal((await rowsOf("select * from public.profiles")).length, 4);
});
test("브라우저 역할은 관리용 함수를 직접 부를 수 없다", async () => {
  const calls = [
    ["select public.chaekdeung_set_user_type($1,'admin')", [memberA]],
    ["select public.chaekdeung_set_user_active($1,false)", [adminId]],
    ["select public.chaekdeung_shelf_view($1, null)", [memberB]],
    ["select public.chaekdeung_random_shelf(null, null, 1)", []],
    ["select public.chaekdeung_followed_shelves($1)", [memberB]],
    ["select public.chaekdeung_create_recommendation($1,$2,1,'메모')", [memberB, memberA]],
    ["select public.chaekdeung_decide_recommendation(1,$1,'shelve')", [memberA]],
    ["select public.chaekdeung_approve_spine_submission(1,$1,'')", [adminId]],
    ["select * from public.chaekdeung_popular_books(5)", []],
  ] as const;
  for (const role of [null, memberA]) {
    await actAs(role);
    for (const [sql, params] of calls) await assert.rejects(db.query(sql, [...params]), { code: "42501" }, sql);
  }
});
test("마지막 관리자는 권한을 해제하거나 정지할 수 없고, 정지된 회원은 쓸 수 없으며 그 책장은 보이지 않는다", async () => {
  await assert.rejects(db.query("select public.chaekdeung_set_user_type($1,'user')", [adminId]), /LAST_ADMIN/);
  await assert.rejects(db.query("select public.chaekdeung_set_user_active($1,false)", [adminId]), /LAST_ADMIN/);
  await assert.rejects(db.query("select public.chaekdeung_deactivate_account($1)", [adminId]), /LAST_ADMIN/);
  await shelve(memberA);
  assert.equal((await shelfView(memberA))!.owner_name, "회원A");
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberA]);
  assert.equal(await shelfView(memberA), null);
  await assert.rejects(db.query("select public.chaekdeung_set_user_type($1,'admin')", [memberA]), /INACTIVE_USER/);
  await actAs(memberA);
  await assert.rejects(db.query("insert into public.shelf_items(book_id) values ($1)", [spinelessId]), { code: "42501" });
  assert.equal(await affected("update public.shelf_items set status='done'"), 0);
  await db.exec("reset role");
  await db.query("select public.chaekdeung_set_user_active($1,true)", [memberA]);
  assert.equal((await shelfView(memberA))!.items.length, 1);
});

test("RLS: 정지된 회원의 책장과 감상평은 Data API로 직접 읽어도 본인과 관리자에게만 보이고, 책 통계에서도 빠진다", async () => {
  await shelve(memberA, bookId, "done");
  await shelve(memberB, bookId, "done");
  await db.query("insert into public.reviews(user_id,book_id,body) values ($1,$2,'A의 감상'),($3,$2,'B의 감상')", [memberA, bookId, memberB]);
  const seen = async (who: string | null) => {
    await actAs(who);
    const shelf = (await rowsOf<{ user_id: string }>("select user_id from public.shelf_items order by user_id")).map((row) => row.user_id);
    const reviews = (await rowsOf<{ body: string }>("select body from public.reviews order by body")).map((row) => row.body);
    await db.exec("reset role");
    return { shelf, reviews };
  };
  const stats = async () => {
    await asService();
    const [row] = await rowsOf<{ shelf_count: number; done_count: number; review_count: number }>(
      "select * from public.chaekdeung_book_stats($1)", [[bookId]],
    );
    await db.exec("reset role");
    return [Number(row.shelf_count), Number(row.done_count), Number(row.review_count)];
  };
  const everything = { shelf: [memberA, memberB], reviews: ["A의 감상", "B의 감상"] };
  assert.deepEqual(await seen(null), everything);
  assert.deepEqual(await stats(), [2, 2, 2]);

  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberA]);
  const withoutA = { shelf: [memberB], reviews: ["B의 감상"] };
  assert.deepEqual(await seen(null), withoutA); // 비회원
  assert.deepEqual(await seen(memberB), withoutA); // 다른 회원
  assert.deepEqual(await seen(memberA), everything); // 본인
  assert.deepEqual(await seen(adminId), everything); // 관리자
  assert.deepEqual(await stats(), [1, 1, 1]);

  await db.query("select public.chaekdeung_set_user_active($1,true)", [memberA]);
  assert.deepEqual(await seen(null), everything);
});

// ---------------------------------------------------------------------------
// 남의 책장 보기, 무작위 책장
// ---------------------------------------------------------------------------
test("남의 책장 보기에는 그 회원의 책장만 담기고 이메일은 없으며, 없는 회원이면 null이다", async () => {
  await shelve(memberA, bookId, "done");
  await shelve(memberB, spinelessId);
  await db.query("insert into public.reviews(user_id,book_id,body,rating) values ($1,$2,'A의 감상',4)", [memberA, bookId]);
  await asService();
  const shelf = (await shelfView(memberA))!;
  assert.equal(shelf.owner_id, memberA);
  assert.equal(shelf.items.length, 1);
  assert.equal(shelf.items[0].book.id, bookId);
  assert.equal(shelf.items[0].review!.body, "A의 감상");
  assert.ok(!JSON.stringify(shelf).includes("a@example.test"));
  assert.equal(await shelfView("99999999-9999-4999-8999-999999999999"), null);
});
test("무작위 책장은 책이 3권 이상인 책장에서만 뽑으며, 본인·방금 본 책장·정지된 회원의 책장은 빼 준다", async () => {
  const titles = await rowsOf<{ id: number }>("select id from public.books order by id limit 4");
  for (const user of [memberA, memberB, memberC]) for (const { id } of titles.slice(0, 3)) await shelve(user, id);
  await shelve(adminId, titles[0].id); // 1권뿐이라 대상이 아님
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberC]);
  const pick = async (user: string | null, lastSeen: string | null) =>
    (await rowsOf<{ owner: string | null }>("select public.chaekdeung_random_shelf($1,$2,3) as owner", [user, lastSeen]))[0].owner;
  const seen = new Set<string | null>();
  for (let index = 0; index < 40; index++) seen.add(await pick(null, null));
  assert.deepEqual([...seen].sort(), [memberA, memberB].sort());
  for (let index = 0; index < 10; index++) {
    assert.equal(await pick(memberA, null), memberB, "본인 책장은 뽑지 않는다");
    assert.equal(await pick(null, memberA), memberB, "방금 본 책장은 뽑지 않는다");
  }
  assert.equal(await pick(memberA, memberB), null);
});
test("무작위 책장을 한 번에 받는 함수: 고른 책장의 내용까지 돌려주고, 방금 본 책장뿐이면 그것을 다시 주며, 없으면 null이다", async () => {
  const titles = await rowsOf<{ id: number }>("select id from public.books order by id limit 3");
  for (const user of [memberA, memberB]) for (const { id } of titles) await shelve(user, id);
  await db.query("insert into public.shelf_follows(follower_id, owner_id) values ($1,$2)", [memberA, memberB]);
  await asService();
  const view = async (viewer: string | null, lastSeen: string | null) =>
    (await rowsOf<{ shelf: ShelfView | null }>("select public.chaekdeung_random_shelf_view($1,$2,3) as shelf", [viewer, lastSeen]))[0].shelf;
  // 본인 책장과 방금 본 책장은 고르지 않고, 책장의 책·주인·팔로우 여부가 한 번에 온다
  for (let index = 0; index < 10; index++) {
    const shelf = (await view(memberA, null))!;
    assert.equal(shelf.owner_id, memberB);
    assert.equal(shelf.owner_name, "회원B");
    assert.equal(shelf.items.length, 3);
    assert.ok(shelf.viewer_follow_id !== null, "보는 사람이 팔로우한 책장이면 팔로우 번호가 함께 온다");
    assert.equal((await view(null, memberA))!.owner_id, memberB);
  }
  // 방금 본 책장을 빼면 고를 책장이 없을 때는 그 책장을 다시 돌려준다
  assert.equal((await view(memberA, memberB))!.owner_id, memberB);
  // 조건에 맞는 책장이 하나도 없으면 null
  await db.exec("reset role");
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberB]);
  await asService();
  assert.equal(await view(memberA, null), null);
  // 브라우저 역할은 이 함수를 부를 수 없다(서버 전용)
  await actAs(memberA);
  await assert.rejects(db.query("select public.chaekdeung_random_shelf_view($1,null,3)", [memberA]), { code: "42501" });
  await actAs(null);
  await assert.rejects(db.query("select public.chaekdeung_random_shelf_view(null,null,3)"), { code: "42501" });
});

test("문장: 내 책장에 꽂은 책에만 여러 개 남기고, 길이와 쪽수를 지키며, 책을 빼면 함께 지워진다", async () => {
  await shelve(memberA, bookId, "to_read");
  await actAs(memberA);
  // 읽기 상태와 상관없이, 한 책에 여러 개
  await db.query("insert into public.quotes(book_id, body, page) values ($1,'첫 문장',12),($1,'둘째 문장',null)", [bookId]);
  assert.equal((await rowsOf("select 1 from public.quotes where user_id=$1 and book_id=$2", [memberA, bookId])).length, 2);
  // 책장에 없는 책에는 남길 수 없다(외래 키)
  await assert.rejects(db.query("insert into public.quotes(book_id, body) values ($1,'없는 책')", [spinelessId]), { code: "23503" });
  // 1~500자, 쪽수 1~9999
  await assert.rejects(db.query("insert into public.quotes(book_id, body) values ($1,'   ')", [bookId]), { code: "23514" });
  await assert.rejects(db.query("insert into public.quotes(book_id, body) values ($1,$2)", [bookId, "가".repeat(501)]), { code: "23514" });
  await db.query("insert into public.quotes(book_id, body) values ($1,$2)", [bookId, "가".repeat(500)]);
  for (const page of [0, 10000, -3]) await assert.rejects(db.query("insert into public.quotes(book_id, body, page) values ($1,'쪽',$2)", [bookId, page]), { code: "23514" });
  // 좋아요 수나 남긴 날을 직접 넣거나 고칠 수 없고, 문장을 고치는 권한도 없다
  await assert.rejects(db.query("insert into public.quotes(book_id, body, like_count) values ($1,'조작',99)", [bookId]), { code: "42501" });
  await assert.rejects(db.query("update public.quotes set body='고침'"), { code: "42501" });
  await assert.rejects(db.query("update public.quotes set like_count=99"), { code: "42501" });
  // 책장에서 책을 빼면 그 책의 내 문장도 함께 지워진다
  assert.equal(await affected("delete from public.shelf_items where user_id=$1 and book_id=$2", [memberA, bookId]), 1);
  await db.exec("reset role");
  assert.equal((await rowsOf("select 1 from public.quotes")).length, 0);
});
test("RLS: 문장은 누구나 읽고, 남의 이름으로 남기거나 남의 문장을 지울 수 없으며, 관리자는 지울 수 있다. 정지된 회원의 문장은 가려진다", async () => {
  await shelve(memberA, bookId, "done");
  await shelve(memberB, bookId, "done");
  await db.query("insert into public.quotes(user_id, book_id, body) values ($1,$2,'A의 문장'),($3,$2,'B의 문장')", [memberA, bookId, memberB]);
  const bodies = async (who: string | null) => {
    await actAs(who);
    const list = (await rowsOf<{ body: string }>("select body from public.quotes order by body")).map((row) => row.body);
    await db.exec("reset role");
    return list;
  };
  assert.deepEqual(await bodies(null), ["A의 문장", "B의 문장"]); // 비회원도 읽는다
  await actAs(memberB);
  // 남의 이름으로 남길 수 없고, 남의 문장은 지워지지 않는다(0행)
  await assert.rejects(db.query("insert into public.quotes(user_id, book_id, body) values ($1,$2,'사칭')", [memberA, bookId]), { code: "42501" });
  assert.equal(await affected("delete from public.quotes where user_id=$1", [memberA]), 0);
  // 본인 문장은 지운다
  assert.equal(await affected("delete from public.quotes where user_id=$1", [memberB]), 1);
  // 비회원은 남기거나 지울 수 없다
  await actAs(null);
  await assert.rejects(db.query("insert into public.quotes(user_id, book_id, body) values ($1,$2,'비회원')", [memberA, bookId]), { code: "42501" });
  await assert.rejects(db.query("delete from public.quotes"), { code: "42501" });
  // 정지된 회원의 문장은 본인과 관리자에게만 보인다
  await db.exec("reset role");
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberA]);
  assert.deepEqual(await bodies(null), []);
  assert.deepEqual(await bodies(memberB), []);
  assert.deepEqual(await bodies(memberA), ["A의 문장"]);
  assert.deepEqual(await bodies(adminId), ["A의 문장"]);
  await db.query("select public.chaekdeung_set_user_active($1,true)", [memberA]);
  // 관리자는 남의 문장을 지울 수 있다
  await actAs(adminId);
  assert.equal(await affected("delete from public.quotes where user_id=$1", [memberA]), 1);
});
test("문장 좋아요: 자기 문장에는 누를 수 없고 한 번만 눌리며, 좋아요 수는 트리거가 맞춘다", async () => {
  await shelve(memberA, bookId, "done");
  await db.query("insert into public.quotes(user_id, book_id, body) values ($1,$2,'A의 문장')", [memberA, bookId]);
  const quoteId = (await rowsOf<{ id: number }>("select id from public.quotes"))[0].id;
  const likeCount = async () => {
    await db.exec("reset role");
    return (await rowsOf<{ like_count: number }>("select like_count from public.quotes where id=$1", [quoteId]))[0].like_count;
  };
  await actAs(memberA);
  await assert.rejects(db.query("insert into public.quote_likes(quote_id) values ($1)", [quoteId]), { code: "42501" });
  await actAs(memberB);
  await db.query("insert into public.quote_likes(quote_id) values ($1)", [quoteId]);
  await assert.rejects(db.query("insert into public.quote_likes(quote_id) values ($1)", [quoteId]), { code: "23505" });
  // 남의 이름으로 누를 수 없다
  await assert.rejects(db.query("insert into public.quote_likes(quote_id, user_id) values ($1,$2)", [quoteId, memberC]), { code: "42501" });
  assert.equal(await likeCount(), 1);
  await actAs(memberC);
  await db.query("insert into public.quote_likes(quote_id) values ($1)", [quoteId]);
  // 내가 누른 좋아요만 읽히고, 남의 좋아요는 취소할 수 없다
  assert.equal((await rowsOf("select 1 from public.quote_likes")).length, 1);
  assert.equal(await affected("delete from public.quote_likes where user_id=$1", [memberB]), 0);
  assert.equal(await likeCount(), 2);
  await actAs(memberB);
  assert.equal(await affected("delete from public.quote_likes where quote_id=$1", [quoteId]), 1);
  assert.equal(await likeCount(), 1);
  // 비회원은 누를 수 없다
  await actAs(null);
  await assert.rejects(db.query("insert into public.quote_likes(quote_id, user_id) values ($1,$2)", [quoteId, memberB]), { code: "42501" });
});
test("책장 보기에는 주인이 모은 문장의 수가 책장 전체와 책마다 함께 온다", async () => {
  await shelve(memberA, bookId, "done");
  await shelve(memberA, spinelessId, "to_read");
  await shelve(memberB, bookId, "done");
  await db.query("insert into public.quotes(user_id, book_id, body) values ($1,$2,'하나'),($1,$2,'둘'),($1,$3,'셋'),($4,$2,'B의 문장')", [memberA, bookId, spinelessId, memberB]);
  await asService();
  const [{ shelf }] = await rowsOf<{ shelf: { quote_count: number; items: { book: { id: number }; quote_count: number }[] } }>(
    "select public.chaekdeung_shelf_view($1) as shelf", [memberA],
  );
  assert.equal(Number(shelf.quote_count), 3);
  assert.deepEqual(shelf.items.map((item) => [item.book.id, Number(item.quote_count)]).sort(), [[bookId, 2], [spinelessId, 1]].sort());
  const [{ shelf: other }] = await rowsOf<{ shelf: { quote_count: number } }>("select public.chaekdeung_shelf_view($1) as shelf", [memberB]);
  assert.equal(Number(other.quote_count), 1);
});

test("책장 찾기: 닉네임의 일부로 찾고, 정지된 회원과 빈 책장은 빼며, 책 많은 순으로 앞쪽 책만 담아 준다", async () => {
  const titles = (await rowsOf<{ id: number }>("select id from public.books order by id limit 10")).map((row) => row.id);
  // 회원A 10권(2권은 다 읽음), 회원B 3권, 회원C는 닉네임을 바꾸고 1권, 관리자는 0권
  for (const [index, id] of titles.entries()) await shelve(memberA, id, index < 2 ? "done" : "to_read");
  for (const id of titles.slice(0, 3)) await shelve(memberB, id);
  await db.query("update public.profiles set name='Night_Reader 100%' where id=$1", [memberC]);
  await shelve(memberC, titles[0]);
  await db.query("insert into public.shelf_follows(follower_id, owner_id) values ($1,$2),($3,$2)", [memberB, memberA, memberC]);
  await asService();
  type Found = {
    owner_id: string; owner_name: string; book_count: number; done_count: number; follower_count: number;
    viewer_follow_id: number | null; overlap_count: number; items: { id: number; book: { id: number } }[];
  };
  const search = async (query: string | null, viewer: string | null = null) =>
    (await rowsOf<{ found: Found[] }>("select public.chaekdeung_search_shelves($1,$2,20,8) as found", [query, viewer]))[0].found;
  const names = async (query: string | null) => (await search(query)).map((row) => row.owner_name);

  // 일부만 맞아도 찾고, 책이 많은 책장이 먼저다. 책이 없는 관리자("관리자")는 나오지 않는다
  assert.deepEqual(await names("회원"), ["회원A", "회원B"]);
  assert.deepEqual(await names("  원A "), ["회원A"]);
  assert.deepEqual(await names("관리"), []);
  // 대소문자를 가리지 않는다
  assert.deepEqual(await names("night"), ["Night_Reader 100%"]);
  // %, _, \ 는 글자 그대로 찾는다("아무 글자"로 읽지 않는다)
  assert.deepEqual(await names("%"), ["Night_Reader 100%"]);
  assert.deepEqual(await names("_"), ["Night_Reader 100%"]);
  assert.deepEqual(await names("t_R"), ["Night_Reader 100%"]);
  assert.deepEqual(await names("회_A"), []);
  assert.deepEqual(await names("\\"), []);
  // 빈 검색어는 빈 목록
  assert.deepEqual(await names(""), []);
  assert.deepEqual(await names("   "), []);
  assert.deepEqual(await names(null), []);

  // 책장마다: 책 수·다 읽은 수·팔로워 수, 앞쪽 8권(주인이 정한 순서), 이메일 없음
  const [a] = await search("회원A");
  assert.deepEqual([Number(a.book_count), Number(a.done_count), Number(a.follower_count)], [10, 2, 2]);
  assert.deepEqual(a.items.map((item) => item.book.id), titles.slice(0, 8));
  assert.equal(a.viewer_follow_id, null);
  assert.equal(Number(a.overlap_count), 0);
  assert.ok(!JSON.stringify(await search("회원")).includes("example.test"), "이메일은 결과에 없다");
  assert.deepEqual(await names("example"), [], "이메일로는 찾을 수 없다");
  // 주인이 순서를 바꾸면 미리 보기도 그 순서다
  await db.exec("reset role");
  const lastItem = (await rowsOf<{ id: number }>("select id from public.shelf_items where user_id=$1 order by position desc limit 1", [memberA]))[0].id;
  await db.query("update public.shelf_items set position = position + 1 where user_id=$1", [memberA]);
  await db.query("update public.shelf_items set position = 1 where id=$1", [lastItem]);
  await asService();
  assert.equal((await search("회원A"))[0].items[0].book.id, titles[9]);

  // 보는 사람이 있으면 팔로우 번호와 겹치는 책 수가 함께 온다(자기 책장은 겹침 0)
  const [seenByB] = await search("회원A", memberB);
  assert.ok(seenByB.viewer_follow_id !== null);
  assert.equal(Number(seenByB.overlap_count), 3);
  const [own] = await search("회원A", memberA);
  assert.equal(Number(own.overlap_count), 0);

  // 정지된 회원의 책장은 나오지 않고, 정지된 팔로워는 팔로워 수에서 빠진다
  await db.exec("reset role");
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberB]);
  await asService();
  assert.deepEqual(await names("회원"), ["회원A"]);
  assert.equal(Number((await search("회원A"))[0].follower_count), 1);

  // 브라우저 역할은 이 함수를 직접 부를 수 없다(서버 전용)
  await actAs(null);
  await assert.rejects(db.query("select public.chaekdeung_search_shelves('회원')"), { code: "42501" });
  await actAs(memberA);
  await assert.rejects(db.query("select public.chaekdeung_search_shelves('회원')"), { code: "42501" });
});

// ---------------------------------------------------------------------------
// 팔로우
// ---------------------------------------------------------------------------
test("팔로우: 본인 이름으로만, 자기 책장·중복은 불가, 내 팔로우만 보인다", async () => {
  await actAs(memberA);
  await db.query("insert into public.shelf_follows(owner_id) values ($1)", [memberB]);
  await assert.rejects(db.query("insert into public.shelf_follows(owner_id) values ($1)", [memberB]), { code: "23505" });
  await assert.rejects(db.query("insert into public.shelf_follows(owner_id) values ($1)", [memberA]), { code: "23514" });
  await assert.rejects(db.query("insert into public.shelf_follows(follower_id,owner_id) values ($1,$2)", [memberC, memberB]), { code: "42501" });
  await actAs(memberB);
  assert.equal((await rowsOf("select * from public.shelf_follows")).length, 0, "나를 팔로우한 사람의 목록은 보이지 않는다");
  assert.equal(await affected("delete from public.shelf_follows"), 0);
  await actAs(memberA);
  assert.equal((await rowsOf("select * from public.shelf_follows")).length, 1);
  assert.equal(await affected("delete from public.shelf_follows where owner_id=$1", [memberB]), 1);
});
test("팔로우한 책장 모아 보기: 책장마다 주인과 책이 나오고, 정지된 회원의 책장은 빠진다", async () => {
  await shelve(memberB);
  await db.query("insert into public.shelf_follows(follower_id,owner_id) values ($1,$2)", [memberA, memberB]);
  const list = async () =>
    (await rowsOf<{ shelves: { owner_id: string; owner_name: string; items: unknown[] }[] }>(
      "select public.chaekdeung_followed_shelves($1) as shelves",
      [memberA],
    ))[0].shelves;
  const [shelf] = await list();
  assert.deepEqual([shelf.owner_id, shelf.owner_name, shelf.items.length], [memberB, "회원B", 1]);
  const view = (await shelfView(memberB, memberA))!;
  assert.equal(view.follower_count, 1);
  assert.ok(view.viewer_follow_id);
  assert.equal((await shelfView(memberB, memberC))!.viewer_follow_id, null);
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberB]);
  assert.deepEqual(await list(), []);
});

// ---------------------------------------------------------------------------
// 추천 → 책장 주인이 꽂기 (회원 간 승인 트랜잭션)
// ---------------------------------------------------------------------------
async function recommend(recommender = memberB, owner = memberA, book = bookId, memo = "꼭 읽어 보세요") {
  await db.exec("reset role");
  return (
    await rowsOf<{ id: number; status: string }>("select * from public.chaekdeung_create_recommendation($1,$2,$3,$4)", [owner, recommender, book, memo])
  )[0];
}
test("추천: 자기 책장·이미 꽂힌 책·같은 책 중복은 안 되고, 한 책장에 대기 중 추천은 3권까지다", async () => {
  const books = (await rowsOf<{ id: number }>("select id from public.books order by id limit 6")).map((row) => row.id);
  await shelve(memberA, books[0]);
  await assert.rejects(recommend(memberA, memberA, books[1]), /SELF_RECOMMENDATION/);
  await assert.rejects(recommend(memberB, memberA, books[0]), /ALREADY_ON_SHELF/);
  assert.equal((await recommend(memberB, memberA, books[1])).status, "pending");
  await assert.rejects(recommend(memberB, memberA, books[1]), /DUPLICATE_RECOMMENDATION/);
  await recommend(memberB, memberA, books[2]);
  await recommend(memberB, memberA, books[3]);
  await assert.rejects(recommend(memberB, memberA, books[4]), /RECOMMENDATION_LIMIT/);
  // 다른 회원은 같은 책장에 따로 3권까지 추천할 수 있다
  assert.equal((await recommend(memberC, memberA, books[4])).status, "pending");
  // 메모는 1~200자여야 한다(표의 제약)
  await assert.rejects(recommend(memberA, memberB, books[5], "   "), { code: "23514" });
  await assert.rejects(recommend(memberA, memberB, books[5], "가".repeat(201)), { code: "23514" });
});
test("RLS: 추천 메모는 책장 주인과 쓴 사람만 읽고, 회원은 추천을 직접 넣거나 상태를 바꿀 수 없다", async () => {
  const { id } = await recommend();
  await actAs(memberC);
  assert.equal((await rowsOf("select * from public.recommendations")).length, 0);
  await assert.rejects(
    db.query("insert into public.recommendations(owner_id,recommender_id,book_id,memo) values ($1,$2,$3,'직접 넣기')", [memberA, memberC, bookId]),
    { code: "42501" },
  );
  await actAs(null);
  await assert.rejects(db.query("select memo from public.recommendations"), { code: "42501" });
  await actAs(memberA);
  assert.equal((await rowsOf<{ memo: string }>("select memo from public.recommendations"))[0].memo, "꼭 읽어 보세요");
  await assert.rejects(db.query("update public.recommendations set status='shelved' where id=$1", [id]), { code: "42501" });
  assert.equal(await affected("update public.recommendations set memo='주인이 고침' where id=$1", [id]), 0);
  assert.equal(await affected("delete from public.recommendations where id=$1", [id]), 0, "주인은 지우지 못하고 돌려보내기만 한다");
  await actAs(memberB);
  assert.equal((await rowsOf("select * from public.recommendations")).length, 1);
  await actAs(adminId);
  assert.equal(await affected("update public.recommendations set memo='관리자가 고친 메모' where id=$1", [id]), 1);
  await actAs(memberB);
  assert.equal(await affected("delete from public.recommendations where id=$1", [id]), 1, "쓴 사람은 대기 중일 때 거둘 수 있다");
});
test("남의 책장에서 방문자는 누가 추천했는지만 보고, 메모는 주인과 쓴 사람에게만 담긴다", async () => {
  await recommend();
  const view = async (viewer: string | null) => (await shelfView(memberA, viewer))!.recommendations[0];
  assert.deepEqual(await view(null), { ...(await view(null)), recommender_name: "회원B", memo: null, mine: false });
  assert.equal((await view(memberC)).memo, null);
  assert.deepEqual([(await view(memberB)).memo, (await view(memberB)).mine], ["꼭 읽어 보세요", true]);
  assert.equal((await view(memberA)).memo, "꼭 읽어 보세요");
});
test("꽂기: 책장 추가·추천 상태·추천 연결이 함께 바뀌고, 다시 눌러도 책이 두 번 꽂히지 않는다", async () => {
  const { id } = await recommend();
  const first = await rowsOf<{ status: string; decided_at: string | null }>("select * from public.chaekdeung_decide_recommendation($1,$2,'shelve')", [id, memberA]);
  assert.equal(first[0].status, "shelved");
  assert.ok(first[0].decided_at);
  const second = await rowsOf<{ status: string }>("select * from public.chaekdeung_decide_recommendation($1,$2,'shelve')", [id, memberA]);
  assert.equal(second[0].status, "shelved");
  const items = await rowsOf<{ status: string; recommendation_id: number }>("select * from public.shelf_items where user_id=$1", [memberA]);
  assert.equal(items.length, 1);
  assert.deepEqual([items[0].status, Number(items[0].recommendation_id)], ["to_read", id]);
  await assert.rejects(db.query("select * from public.chaekdeung_decide_recommendation($1,$2,'return')", [id, memberA]), /RECOMMENDATION_NOT_PENDING/);
  const shelf = (await shelfView(memberA))!;
  assert.equal(shelf.items[0].recommended_by_name, "회원B");
  assert.equal(shelf.recommendations.length, 0);
});
test("결정은 책장 주인만 할 수 있다: 쓴 사람·다른 회원·관리자가 대신 꽂거나 돌려보낼 수 없다", async () => {
  const { id } = await recommend();
  for (const other of [memberB, memberC, adminId])
    for (const action of ["shelve", "return"])
      await assert.rejects(db.query("select * from public.chaekdeung_decide_recommendation($1,$2,$3)", [id, other, action]), /NOT_SHELF_OWNER/);
  assert.equal((await rowsOf<{ status: string }>("select status from public.recommendations where id=$1", [id]))[0].status, "pending");
  assert.equal((await rowsOf("select 1 from public.shelf_items where user_id=$1", [memberA])).length, 0);
  await assert.rejects(db.query("select * from public.chaekdeung_decide_recommendation(99999,$1,'shelve')", [memberA]), /RECOMMENDATION_NOT_FOUND/);
  await assert.rejects(db.query("select * from public.chaekdeung_decide_recommendation($1,$2,'burn')", [id, memberA]), { code: "23514" });
});
test("돌려보내기는 상태만 바꾸고 책장은 그대로다", async () => {
  const { id } = await recommend();
  const [returned] = await rowsOf<{ status: string }>("select * from public.chaekdeung_decide_recommendation($1,$2,'return')", [id, memberA]);
  assert.equal(returned.status, "returned");
  assert.equal((await rowsOf("select 1 from public.shelf_items where user_id=$1", [memberA])).length, 0);
  // 돌려보낸 뒤에는 같은 책을 다시 추천할 수 있다
  assert.equal((await recommend()).status, "pending");
});
test("꽂기 도중 실패하면 책장에 넣은 책도 함께 취소된다(트랜잭션)", async () => {
  const { id } = await recommend();
  await db.exec(`create function public.fail_now() returns trigger language plpgsql as $$ begin raise exception 'forced failure'; end $$;
    create trigger fail_now before update on public.recommendations for each row execute function public.fail_now();`);
  await assert.rejects(db.query("select * from public.chaekdeung_decide_recommendation($1,$2,'shelve')", [id, memberA]), /forced failure/);
  assert.equal((await rowsOf("select 1 from public.shelf_items where user_id=$1", [memberA])).length, 0);
  assert.equal((await rowsOf<{ status: string }>("select status from public.recommendations where id=$1", [id]))[0].status, "pending");
});
test("주인이 그 사이 같은 책을 직접 꽂았어도 꽂기는 한 권만 남기고 추천 연결을 붙인다", async () => {
  const { id } = await recommend();
  const itemId = await shelve(memberA, bookId, "reading");
  await db.query("select * from public.chaekdeung_decide_recommendation($1,$2,'shelve')", [id, memberA]);
  const items = await rowsOf<{ id: number; status: string; recommendation_id: number }>("select * from public.shelf_items where user_id=$1", [memberA]);
  assert.equal(items.length, 1);
  assert.deepEqual([items[0].id, items[0].status, Number(items[0].recommendation_id)], [itemId, "reading", id]);
});

// ---------------------------------------------------------------------------
// 책등 사진 제보 → 관리자 승인 (관리자 승인 트랜잭션)
// ---------------------------------------------------------------------------
const imagePath = (book: number, tail = "0") => `${book}/00000000-0000-4000-8000-00000000000${tail}.jpg`;
const publicUrl = (book: number, tail = "0") => `https://example.supabase.co/storage/v1/object/public/spines/${imagePath(book, tail)}`;
async function submitSpine(user: string, tail = "0", book = spinelessId) {
  await actAs(user);
  const [row] = await rowsOf<{ id: number }>(
    "insert into public.spine_submissions(book_id,image_path,width_px,height_px) values ($1,$2,120,1100) returning id",
    [book, imagePath(book, tail)],
  );
  await db.exec("reset role");
  return row.id;
}
test("RLS: 책등 사진은 내 책장에 꽂은, 책등 사진이 없는 책에만 올리고 대기 중 제보는 한 건이다", async () => {
  await actAs(memberA);
  const insert = "insert into public.spine_submissions(book_id,image_path,width_px,height_px) values ($1,$2,120,1100)";
  await assert.rejects(db.query(insert, [spinelessId, imagePath(spinelessId)]), { code: "42501" }, "꽂지 않은 책");
  await shelve(memberA, spinelessId);
  await shelve(memberA, bookId);
  await actAs(memberA);
  await assert.rejects(db.query(insert, [bookId, imagePath(bookId)]), { code: "42501" }, "이미 책등 사진이 있는 책");
  await assert.rejects(db.query(insert, [spinelessId, "../../etc/passwd"]), { code: "23514" }, "서버가 정한 경로 모양만");
  await assert.rejects(
    db.query("insert into public.spine_submissions(book_id,submitter_id,image_path,width_px,height_px) values ($1,$2,$3,1,3)", [spinelessId, memberB, imagePath(spinelessId)]),
    { code: "42501" },
    "남의 이름으로",
  );
  await db.query(insert, [spinelessId, imagePath(spinelessId, "1")]);
  await assert.rejects(db.query(insert, [spinelessId, imagePath(spinelessId, "2")]), { code: "23505" }, "대기 중 중복");
  await assert.rejects(db.query("update public.spine_submissions set status='approved'"), { code: "42501" });
  await actAs(memberB);
  assert.equal((await rowsOf("select * from public.spine_submissions")).length, 0);
  await actAs(adminId);
  assert.equal((await rowsOf("select * from public.spine_submissions")).length, 1);
  await actAs(memberA);
  assert.equal(await affected("delete from public.spine_submissions"), 1, "대기 중인 본인 제보는 취소할 수 있다");
});
test("승인하면 책의 책등 정보·제보 상태·처리자가 함께 바뀌고 같은 책의 다른 대기 제보는 반려된다", async () => {
  await shelve(memberA, spinelessId);
  await shelve(memberB, spinelessId);
  const first = await submitSpine(memberA, "1");
  const second = await submitSpine(memberB, "2");
  const [book] = await rowsOf<{ has_spine: boolean; spine_url: string; spine_width_px: number; spine_height_px: number; spine_submitted_by: string }>(
    "select * from public.chaekdeung_approve_spine_submission($1,$2,$3)",
    [first, adminId, publicUrl(spinelessId, "1")],
  );
  assert.deepEqual(
    [book.has_spine, book.spine_url, book.spine_width_px, book.spine_height_px, book.spine_submitted_by],
    [true, publicUrl(spinelessId, "1"), 120, 1100, memberA],
  );
  const submissions = await rowsOf<{ id: number; status: string; reviewed_by: string; reviewed_at: string; reject_reason: string }>(
    "select * from public.spine_submissions order by id",
  );
  assert.deepEqual(submissions.map((row) => [row.id, row.status, row.reviewed_by]), [[first, "approved", adminId], [second, "rejected", adminId]]);
  assert.ok(submissions.every((row) => row.reviewed_at));
  assert.match(submissions[1].reject_reason, /먼저 승인/);
  // 다시 눌러도 같은 책을 돌려주고, 이미 반려된 제보는 승인할 수 없다
  const again = await rowsOf<{ spine_url: string }>("select * from public.chaekdeung_approve_spine_submission($1,$2,$3)", [first, adminId, publicUrl(spinelessId, "9")]);
  assert.equal(again[0].spine_url, publicUrl(spinelessId, "1"));
  await assert.rejects(db.query("select * from public.chaekdeung_approve_spine_submission($1,$2,$3)", [second, adminId, publicUrl(spinelessId, "2")]), /SUBMISSION_NOT_PENDING/);
});
test("관리자가 아니면 승인할 수 없다", async () => {
  await shelve(memberA, spinelessId);
  const id = await submitSpine(memberA);
  for (const other of [memberA, memberB])
    await assert.rejects(db.query("select * from public.chaekdeung_approve_spine_submission($1,$2,$3)", [id, other, publicUrl(spinelessId)]), /REVIEWER_NOT_ADMIN/);
  await db.query("select public.chaekdeung_set_user_type($1,'admin')", [memberB]);
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberB]);
  await assert.rejects(db.query("select * from public.chaekdeung_approve_spine_submission($1,$2,$3)", [id, memberB, publicUrl(spinelessId)]), /REVIEWER_NOT_ADMIN/);
  assert.equal((await rowsOf<{ has_spine: boolean }>("select has_spine from public.books where id=$1", [spinelessId]))[0].has_spine, false);
  await assert.rejects(db.query("select * from public.chaekdeung_approve_spine_submission(99999,$1,$2)", [adminId, publicUrl(spinelessId)]), /SUBMISSION_NOT_FOUND/);
});
test("승인 도중 실패하면 책의 책등 정보도 함께 취소된다(트랜잭션)", async () => {
  await shelve(memberA, spinelessId);
  const id = await submitSpine(memberA);
  await db.exec(`create function public.fail_now() returns trigger language plpgsql as $$ begin raise exception 'forced failure'; end $$;
    create trigger fail_now before update on public.spine_submissions for each row execute function public.fail_now();`);
  await assert.rejects(db.query("select * from public.chaekdeung_approve_spine_submission($1,$2,$3)", [id, adminId, publicUrl(spinelessId)]), /forced failure/);
  const [book] = await rowsOf<{ has_spine: boolean; spine_url: string; spine_submitted_by: string | null }>("select * from public.books where id=$1", [spinelessId]);
  assert.deepEqual([book.has_spine, book.spine_url, book.spine_submitted_by], [false, "", null]);
  assert.equal((await rowsOf<{ status: string }>("select status from public.spine_submissions where id=$1", [id]))[0].status, "pending");
});
test("승인할 때 넘긴 주소가 우리 저장소의 공개 폴더가 아니면 DB가 거절하고 아무것도 바뀌지 않는다", async () => {
  await shelve(memberA, spinelessId);
  const id = await submitSpine(memberA);
  await assert.rejects(db.query("select * from public.chaekdeung_approve_spine_submission($1,$2,'https://evil.example/spine.jpg')", [id, adminId]), { code: "23514" });
  assert.equal((await rowsOf<{ status: string }>("select status from public.spine_submissions where id=$1", [id]))[0].status, "pending");
});

// ---------------------------------------------------------------------------
// 인기 TOP
// ---------------------------------------------------------------------------
test("인기 TOP은 많이 꽂힌 순서이고, 정지된 회원의 책장은 세지 않는다", async () => {
  const [first, second] = (await rowsOf<{ id: number }>("select id from public.books order by id limit 2")).map((row) => row.id);
  await shelve(memberA, first, "done");
  await shelve(memberB, first);
  await shelve(memberC, first);
  await shelve(memberA, second);
  await shelve(memberB, second, "done");
  await db.query("insert into public.reviews(user_id,book_id,body) values ($1,$2,'감상')", [memberA, first]);
  await asService();
  let top = await rowsOf<{ book_id: number; shelf_count: number; done_count: number; review_count: number }>("select * from public.chaekdeung_popular_books(10)");
  assert.deepEqual(top.map((row) => [Number(row.book_id), Number(row.shelf_count), Number(row.done_count), Number(row.review_count)]), [[first, 3, 1, 1], [second, 2, 1, 0]]);
  await db.exec("reset role");
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberC]);
  await db.query("select public.chaekdeung_set_user_active($1,false)", [memberB]);
  top = await rowsOf("select * from public.chaekdeung_popular_books(1)");
  assert.deepEqual(top.map((row) => [Number(row.book_id), Number(row.shelf_count)]), [[first, 1]]);
});

// ---------------------------------------------------------------------------
// SQL Editor용 권한 검증 스크립트
// ---------------------------------------------------------------------------
test("SQL Editor용 rls-verify.sql은 모든 항목을 통과하고 검사 데이터를 남기지 않는다", async () => {
  const verify = readFileSync(path.join(__dirname, "../../supabase/rls-verify.sql"), "utf8");
  const count = async () =>
    (await rowsOf<{ n: number }>(
      "select (select count(*) from auth.users)::int + (select count(*) from public.shelf_items)::int + (select count(*) from public.reviews)::int as n",
    ))[0].n;
  const before = await count();
  const results = await db.exec(verify);
  const rows = results.at(-1)!.rows as { pass: boolean; actor: string; action: string }[];
  assert.ok(rows.length >= 16, `검사 항목 ${rows.length}건`);
  for (const row of rows) assert.equal(row.pass, true, `${row.actor}: ${row.action}`);
  assert.equal(await count(), before);
  assert.equal((await rowsOf("select 1 from auth.users where email like 'rls-%'")).length, 0);
});
