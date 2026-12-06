import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { getSupabase } from "../src/config/supabase";
import { getSpineStorage } from "../src/services/storage.service";
import { insertDemoQuotes } from "./demo-quotes";
import {
  FOUND_FROM,
  MEMBERS,
  RECOMMENDATIONS,
  REVIEWS,
  SPINE_SUBMISSIONS,
  queryOf,
  statusOf,
} from "./demo-plan";

// 시연·채점용 예시 데이터를 만듭니다: 예시 회원(관리자 1명 포함)과 각자의 책장·감상평·좋아요·팔로우,
// 결정을 기다리는 추천, 심사를 기다리는 책등 사진 제보.
//   npm run demo:seed
// 먼저 supabase/schema.sql과 seed.sql(책 목록)을 실행해 두어야 합니다.
// 책은 supabase/seed-books.json에 고정해 둔 것만 쓰므로 예스24를 부르지 않습니다(배포한 DB에도 같은 내용이 들어갑니다).
// 계정은 Supabase Auth를 거쳐 만들고, 비밀번호는 무작위로 정해 .env.demo-accounts.local(git 제외)에 저장합니다.

const seed: { queries: Record<string, number | null> } = JSON.parse(
  readFileSync(
    path.join(__dirname, "..", "..", "supabase", "seed-books.json"),
    "utf8",
  ),
);
const goodsNoOf = (book: string) =>
  book.startsWith("#") ? Number(book.slice(1)) : (seed.queries[book] ?? null);

// 날짜·좋아요·팔로우는 무작위가 아니라 이름에서 뽑은 값으로 정해, 언제 실행해도 같은 예시가 나오게 합니다.
function hash(value: string) {
  let result = 2166136261;
  for (const char of value) {
    result ^= char.codePointAt(0)!;
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
const DAY = 86_400_000;
const TODAY = Date.parse("2026-12-06T12:00:00+09:00");
const iso = (time: number) => new Date(time).toISOString();

// 시연용 책등 사진: 단색 바탕에 띠 두 줄이 있는 세로로 긴 PNG를 직접 만듭니다.
function spinePng(
  [r, g, b]: [number, number, number],
  width = 132,
  height = 1180,
): Buffer {
  const row = Buffer.alloc(1 + width * 3);
  const raw = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y++) {
    const band = (y > 70 && y < 86) || (y > height - 150 && y < height - 96);
    for (let x = 0; x < width; x++) {
      const shade = 1 - 0.08 * Math.abs(x / width - 0.5) * 2;
      const pixel = band ? [240, 236, 226] : [r * shade, g * shade, b * shade];
      row[1 + x * 3] = pixel[0];
      row[2 + x * 3] = pixel[1];
      row[3 + x * 3] = pixel[2];
    }
    row.copy(raw, y * row.length);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8비트 RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// 예시 회원들의 책장·감상평·팔로우·좋아요·문장·추천·책등 제보를 넣습니다(회원 계정은 이미 있어야 함).
//   userId: 닉네임 → 회원 ID
// 처음 시드할 때(아래 main)와, 이미 있는 예시 계정의 내용만 새로 넣을 때(reseed-demo.ts) 함께 씁니다.
export async function fillDemoData(userId: Map<string, string>) {
  const db = getSupabase();
  const must = <T>(
    result: { data: T; error: { message: string } | null },
    what: string,
  ): T => {
    if (result.error) throw new Error(`${what}: ${result.error.message}`);
    return result.data;
  };
  const id = (name: string) => userId.get(name)!;

  const books =
    must(
      await db.from("books").select("id,yes24_goods_no,has_spine").limit(2000),
      "책 목록 읽기",
    ) ?? [];
  if (!books.length)
    throw new Error(
      "책 목록이 비어 있습니다. 먼저 supabase/seed.sql을 실행하세요.",
    );
  const idByGoodsNo = new Map(
    books.map((book) => [Number(book.yes24_goods_no), Number(book.id)]),
  );
  const bookId = (book: string) => {
    const goodsNo = goodsNoOf(book);
    return goodsNo === null ? undefined : idByGoodsNo.get(goodsNo);
  };
  const goodsNoById = new Map(books.map((book) => [Number(book.id), Number(book.yes24_goods_no)]));

  // 2) 책장: 설계도에 적힌 순서가 그 책장의 순서(position)입니다. 다 읽은 날은 지난 2년 안에 흩어 놓습니다.
  const shelves = new Map<
    string,
    Map<number, { status: string; finishedAt: number | null }>
  >();
  for (const member of MEMBERS) {
    const shelf = new Map<
      number,
      { status: string; finishedAt: number | null }
    >();
    const rows = [];
    for (const [index, entry] of member.books.entries()) {
      const book = queryOf(entry);
      const found = bookId(book);
      if (found === undefined) {
        console.warn(
          `  (건너뜀) ${member.name}: '${book}' — seed-books.json에 없는 책`,
        );
        continue;
      }
      if (shelf.has(found)) continue;
      const status = statusOf(entry);
      const finishedAt =
        status === "done"
          ? TODAY - (3 + (hash(`${member.name}/${book}`) % 700)) * DAY
          : null;
      const from = FOUND_FROM.find(
        ([who, what]) => who === member.name && what === book,
      )?.[2];
      shelf.set(found, { status, finishedAt });
      rows.push({
        user_id: id(member.name),
        book_id: found,
        status,
        position: rows.length + 1,
        added_at: iso(TODAY - 730 * DAY + index * 3_600_000),
        finished_at: finishedAt === null ? null : iso(finishedAt),
        found_from: from ? id(from) : null,
        found_from_name: from ?? "",
      });
    }
    must(await db.from("shelf_items").insert(rows), `${member.name}의 책장`);
    shelves.set(member.name, shelf);
  }

  // 3) 감상평: 다 읽은 책에만, 다 읽은 날 며칠 뒤에 쓴 것으로 남깁니다.
  const reviewRows = [];
  for (const [name, list] of Object.entries(REVIEWS)) {
    for (const [book, rating, body] of list) {
      const found = bookId(book);
      const item =
        found === undefined ? undefined : shelves.get(name)?.get(found);
      if (!item || item.finishedAt === null) {
        console.warn(
          `  (건너뜀) ${name}의 감상평: '${book}' — 다 읽은 책이 아님`,
        );
        continue;
      }
      reviewRows.push({
        user_id: id(name),
        book_id: found!,
        rating,
        body,
        created_at: iso(
          Math.min(
            item.finishedAt + (hash(`${name}/${book}/r`) % 6) * DAY,
            TODAY,
          ),
        ),
      });
    }
  }
  const reviews =
    must(
      await db.from("reviews").insert(reviewRows).select("id,user_id,book_id"),
      "감상평",
    ) ?? [];

  // 4) 팔로우: 책이 많이 겹치는 책장 한두 개씩.
  const names = MEMBERS.map((member) => member.name);
  const overlap = (first: string, second: string) =>
    [...shelves.get(first)!.keys()].filter((book) =>
      shelves.get(second)!.has(book),
    ).length;
  const follows = new Set<string>();
  for (const name of names) {
    const ranked = names
      .filter((other) => other !== name && overlap(name, other) > 0)
      .sort(
        (first, second) =>
          overlap(name, second) - overlap(name, first) ||
          hash(name + first) - hash(name + second),
      );
    for (const other of ranked.slice(0, 1 + (hash(name) % 2)))
      follows.add(`${name}>${other}`);
  }
  // 명진의 책장에는 '팔로우한 책장' 화면이 볼 만하도록 몇 개를 더 둡니다.
  for (const other of ["소금빵", "새벽독서", "느린책갈피"])
    follows.add(`명진>${other}`);
  const followRows = [...follows].slice(0, 40).map((pair) => {
    const [follower, owner] = pair.split(">");
    return { follower_id: id(follower), owner_id: id(owner) };
  });
  must(await db.from("shelf_follows").insert(followRows), "팔로우");
  const followsOf = (follower: string, owner: string) =>
    follows.has(`${follower}>${owner}`);

  // 5) 좋아요: 같은 책을 꽂았거나 그 사람을 팔로우하는 회원이 누릅니다.
  const nameOf = new Map([...userId].map(([name, value]) => [value, name]));
  const likeRows = [];
  for (const review of reviews) {
    const author = nameOf.get(review.user_id)!;
    for (const liker of names) {
      if (liker === author) continue;
      // DB가 매긴 책 번호는 넣는 순서에 따라 달라지므로, 어디서 실행해도 같은 결과가 되게 예스24 상품번호로 정합니다.
      const roll = hash(`${liker}/${author}/${goodsNoById.get(Number(review.book_id))}`) % 12;
      const sameBook = shelves.get(liker)!.has(Number(review.book_id));
      if (
        (sameBook && roll < 8) ||
        (followsOf(liker, author) && roll < 6) ||
        roll === 0
      )
        likeRows.push({ review_id: Number(review.id), user_id: id(liker) });
    }
  }
  must(await db.from("review_likes").insert(likeRows), "좋아요");

  // 5-1) 모은 문장(저작권이 끝난 작품의 구절만)과 그 좋아요
  const quotesAdded = await insertDemoQuotes();

  // 6) 추천과 결정은 화면에서 누를 때와 같은 DB 함수로 넣어, 규칙 검사를 똑같이 거칩니다.
  let pending = 0;
  for (const [recommender, owner, book, memo, shelved] of RECOMMENDATIONS) {
    const found = bookId(book);
    if (found === undefined) {
      console.warn(`  (건너뜀) 추천: '${book}' — seed-books.json에 없는 책`);
      continue;
    }
    const created = must(
      await db.rpc("chaekdeung_create_recommendation", {
        p_owner_id: id(owner),
        p_recommender_id: id(recommender),
        p_book_id: found,
        p_memo: memo,
      }),
      `추천(${recommender} → ${owner}, ${book})`,
    );
    if (shelved)
      must(
        await db.rpc("chaekdeung_decide_recommendation", {
          p_recommendation_id: Number(created![0].id),
          p_owner_id: id(owner),
          p_action: "shelve",
        }),
        "추천 꽂기",
      );
    else pending += 1;
  }

  // 7) 책등 사진 제보(심사 대기)
  const storage = getSpineStorage();
  let submissions = 0;
  for (const [submitter, book, color] of SPINE_SUBMISSIONS) {
    const found = bookId(book);
    if (found === undefined) continue;
    const image = spinePng(color);
    const imagePath = `${found}/${randomUUID()}.png`;
    await storage.savePending(imagePath, image, "image/png");
    must(
      await db.from("spine_submissions").insert({
        book_id: found,
        submitter_id: id(submitter),
        image_path: imagePath,
        width_px: 132,
        height_px: 1180,
      }),
      "책등 사진 제보",
    );
    submissions += 1;
  }

  const used = new Set(
    [...shelves.values()].flatMap((shelf) => [...shelf.keys()]),
  );
  const withSpine = books.filter(
    (book) => used.has(Number(book.id)) && book.has_spine,
  ).length;
  const sizes = [...shelves.values()].map((shelf) => shelf.size);
  console.log(
    `책장 ${shelves.size}개 (책장마다 ${Math.min(...sizes)}~${Math.max(...sizes)}권)`,
  );
  console.log(
    `책 ${used.size}권 (책등 사진 있음 ${withSpine}권, 없음 ${used.size - withSpine}권)`,
  );
  console.log(
    `감상평 ${reviews.length}편, 좋아요 ${likeRows.length}개, 팔로우 ${followRows.length}건`,
  );
  console.log(`대기 중 추천 ${pending}건, 대기 중 책등 제보 ${submissions}건`);
  console.log(`모은 문장 ${quotesAdded.added}개(좋아요 ${quotesAdded.likes}개)`);
}

async function main() {
  const db = getSupabase();
  const must = <T>(
    result: { data: T; error: { message: string } | null },
    what: string,
  ): T => {
    if (result.error) throw new Error(`${what}: ${result.error.message}`);
    return result.data;
  };
  const anyBook = must(await db.from("books").select("id").limit(1), "책 목록 읽기") ?? [];
  if (!anyBook.length) throw new Error("책 목록이 비어 있습니다. 먼저 supabase/seed.sql을 실행하세요.");

  // 1) 회원
  const lines = [
    "# 예시 계정 (git 제외). 시연·채점할 때 이 이메일과 비밀번호로 로그인합니다.",
  ];
  const userId = new Map<string, string>();
  for (const member of MEMBERS) {
    const password = `Book!${randomBytes(8).toString("base64url")}`;
    const created = await db.auth.admin.createUser({
      email: member.email,
      password,
      email_confirm: true,
      user_metadata: { name: member.name },
    });
    if (created.error) {
      if (/already|registered|exists/i.test(created.error.message))
        throw new Error(
          "예시 계정이 이미 있습니다. 새로 만들려면 예시 계정을 지우거나 로컬 DB를 초기화한 뒤 다시 실행하세요.",
        );
      throw created.error;
    }
    userId.set(member.name, created.data.user.id);
    lines.push(
      `${member.key}_NAME=${member.name}`,
      `${member.key}_EMAIL=${member.email}`,
      `${member.key}_PASSWORD=${password}`,
    );
    if (member.admin)
      must(
        await db.rpc("chaekdeung_set_user_type", {
          p_user_id: created.data.user.id,
          p_user_type: "admin",
        }),
        "관리자 지정",
      );
  }
  // 계정을 만든 직후에 적어 둡니다(뒤 단계가 실패해도 로그인 정보가 남도록).
  // 배포한 Supabase에 넣을 때는 DEMO_ACCOUNTS_FILE로 다른 파일 이름을 줍니다(.env.* 는 커밋되지 않습니다).
  const accountsFile = process.env.DEMO_ACCOUNTS_FILE?.trim() || ".env.demo-accounts.local";
  if (!/^\.env\.[\w.-]+$/.test(accountsFile))
    throw new Error("DEMO_ACCOUNTS_FILE은 .env.로 시작하는 파일 이름이어야 합니다(커밋되지 않도록).");
  writeFileSync(accountsFile, lines.join("\n") + "\n", { mode: 0o600 });


  await fillDemoData(userId);
  console.log(
    `로그인 정보는 server/${accountsFile} 에 저장했습니다(커밋되지 않습니다).`,
  );
}
// 이 파일을 직접 실행했을 때만 예시 회원을 만듭니다(reseed-demo.ts가 fillDemoData만 가져다 쓸 수 있게).
if (require.main === module)
  main().catch((error) => {
    console.error(error.message ?? error);
    process.exitCode = 1;
  });
