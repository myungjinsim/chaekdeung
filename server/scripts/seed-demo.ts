import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { getSupabase } from "../src/config/supabase";
import { getSpineStorage } from "../src/services/storage.service";

// 시연·채점용 예시 데이터를 만듭니다: 관리자 1명 + 회원 6명, 각자의 책장·감상평·좋아요·팔로우,
// 결정을 기다리는 추천, 심사를 기다리는 책등 사진 제보.
// 먼저 supabase/schema.sql과 seed.sql(책 목록)을 실행해 두어야 합니다.
// 계정은 Supabase Auth를 거쳐 만들고, 비밀번호는 무작위로 정해 .env.demo-accounts.local(git 제외)에 저장합니다.
//   npm run demo:seed

type Status = "to_read" | "reading" | "done";
type Member = {
  key: string;
  email: string;
  name: string;
  admin?: boolean;
  codeOnly?: boolean;
  // [책 제목, 읽기 상태, (남의 책장에서 발견해 꽂았다면) 그 책장 주인]
  shelf: [title: string, status: Status, foundFrom?: string][];
  reviews?: [title: string, rating: number, body: string][];
};

const MEMBERS: Member[] = [
  {
    key: "ADMIN",
    email: "chaekdeung.admin@example.com",
    name: "책등지기",
    admin: true,
    shelf: [["어린 왕자", "done"], ["스토너", "reading"], ["자기만의 방·3기니", "to_read"]],
    reviews: [["어린 왕자", 5, "책장을 만들면서 제일 먼저 꽂은 책."]],
  },
  {
    key: "MEMBER_A",
    email: "chaekdeung.myungjin@example.com",
    name: "명진",
    shelf: [
      ["소년이 온다", "done"], ["작별하지 않는다", "done"], ["채식주의자", "done"], ["모순", "to_read"],
      ["불편한 편의점", "done"], ["아몬드 (청소년판)", "reading"], ["데미안", "to_read"], ["코스모스", "to_read"],
      ["사피엔스", "done", "새벽독서"], ["어린 왕자", "to_read"], ["이처럼 사소한 것들", "done"], ["구의 증명", "to_read", "문장수집가"],
      ["스토너", "done"], ["싯다르타", "to_read"], ["1984", "done"], ["달러구트 꿈 백화점 0", "to_read"],
      ["급류", "reading"], ["불완전 채식주의자", "to_read"],
    ],
    reviews: [
      ["소년이 온다", 5, "읽는 내내 숨을 고르게 쉬기 어려웠다. 다 읽고 나서 한동안 책을 덮은 채 앉아 있었다. 잊지 않는 것도 할 수 있는 일이라는 걸 배웠다."],
      ["스토너", 5, "대단한 사건이 없는데도 한 사람의 생이 이렇게 묵직할 수 있다는 게 놀랍다. 조용히 자기 일을 하는 사람을 다시 보게 됐다."],
      ["1984", 4, "예전에 읽었을 때는 먼 나라 이야기 같았는데, 다시 읽으니 쓸 수 있는 말이 줄어드는 대목이 제일 무서웠다."],
      ["불편한 편의점", 4, "가볍게 집었다가 생각보다 오래 붙들고 있었다. 밤에 보는 편의점 불빛이 조금 다르게 보인다."],
    ],
  },
  {
    key: "MEMBER_B",
    email: "chaekdeung.saltbread@example.com",
    name: "소금빵",
    shelf: [
      ["불편한 편의점", "done", "명진"], ["달러구트 꿈 백화점 0", "done"], ["아몬드 (청소년판)", "done"],
      ["천 개의 파랑", "done"], ["지구 끝의 온실", "reading"], ["우리가 빛의 속도로 갈 수 없다면", "to_read"],
      ["피프티 피플", "to_read"], ["밝은 밤", "done"], ["쇼코의 미소", "to_read"], ["여행의 이유", "done"],
      ["무민은 채식주의자", "to_read"],
    ],
    reviews: [
      ["달러구트 꿈 백화점 0", 4, "잠들기 전에 한 장씩 읽기 좋았다. 꿈을 고른다는 설정만으로도 하루가 조금 느슨해진다."],
      ["천 개의 파랑", 5, "느리게 달려도 된다는 말을 로봇한테 듣게 될 줄은 몰랐다. 마지막 장면에서 결국 울었다."],
      ["밝은 밤", 5, "할머니의 이야기를 듣는 밤들이 부러웠다. 다 읽고 나서 엄마한테 전화를 걸었다."],
    ],
  },
  {
    key: "MEMBER_C",
    email: "chaekdeung.dawn@example.com",
    name: "새벽독서",
    shelf: [
      ["코스모스", "done"], ["사피엔스", "done"], ["총 균 쇠", "reading"],
      ["이기적 유전자 The Selfish Gene : 50주년 기념판", "to_read"], ["침묵의 봄", "done"],
      ["숨결이 바람 될 때", "done"], ["1984", "to_read"], ["데미안", "done"], ["싯다르타", "done"],
    ],
    reviews: [
      ["코스모스", 5, "새벽에 조금씩, 석 달에 걸쳐 읽었다. 내가 얼마나 작은지 알게 됐는데 이상하게 마음이 편해졌다."],
      ["사피엔스", 4, "동의하지 않는 대목도 많았지만, 당연하게 여기던 것들을 한 번씩 의심하게 만든다."],
      ["침묵의 봄", 4, "오래된 책인데 경고는 여전히 유효하다. 숫자보다 문장이 더 오래 남는다."],
    ],
  },
  {
    key: "MEMBER_D",
    email: "chaekdeung.slow@example.com",
    name: "느린책갈피",
    codeOnly: true,
    shelf: [
      ["스토너", "done"], ["참을 수 없는 존재의 가벼움", "reading"], ["노르웨이의 숲", "done"],
      ["호밀밭의 파수꾼", "to_read"], ["변신 시골의사", "to_read"], ["자기만의 방·3기니", "done"],
      ["이처럼 사소한 것들", "done"],
    ],
    reviews: [
      ["스토너", 5, "두 번째 읽었다. 처음엔 쓸쓸했고 이번엔 단단했다."],
      ["노르웨이의 숲", 3, "스무 살에 읽었으면 달랐을 것 같다. 지금은 인물들이 조금 멀게 느껴진다."],
    ],
  },
  {
    key: "MEMBER_E",
    email: "chaekdeung.science@example.com",
    name: "이과생",
    shelf: [
      ["코스모스", "reading", "새벽독서"], ["이기적 유전자 The Selfish Gene : 50주년 기념판", "done"], ["총 균 쇠", "done"],
      ["지구 끝의 온실", "done"], ["우리가 빛의 속도로 갈 수 없다면", "done"], ["사피엔스", "to_read"],
      ["채식주의자 (큰글자도서)", "to_read"],
    ],
    reviews: [
      ["이기적 유전자 The Selfish Gene : 50주년 기념판", 5, "제목 때문에 오해했던 책. 읽고 나면 오히려 협력이 왜 생겨나는지가 궁금해진다."],
      ["총 균 쇠", 4, "두껍지만 질문 하나를 끝까지 밀고 가는 힘이 좋다. 지도를 펴 놓고 읽으면 더 재미있다."],
      ["지구 끝의 온실", 4, "과학 이야기인 줄 알았는데 결국 사람들이 서로를 돌보는 이야기였다."],
    ],
  },
  {
    key: "MEMBER_F",
    email: "chaekdeung.sentence@example.com",
    name: "문장수집가",
    shelf: [
      ["소년이 온다", "done", "명진"], ["작별하지 않는다", "reading"], ["밝은 밤", "done", "소금빵"], ["쇼코의 미소", "done"],
      ["모순", "done"], ["구의 증명", "done"], ["급류", "done"], ["아무튼, 술", "done"],
      ["여행의 이유", "to_read"], ["어린 왕자", "done"], ["돼지를 키운 채식주의자 (큰글자도서)", "to_read"],
    ],
    reviews: [
      ["소년이 온다", 5, "밑줄을 긋다가 멈췄다. 어떤 문장은 옮겨 적는 것조차 조심스럽다."],
      ["모순", 4, "이모와 엄마의 삶을 나란히 놓고 보는 구성이 좋았다. 마지막 선택을 두고 친구와 한참 이야기했다."],
      ["구의 증명", 4, "사랑을 이렇게까지 밀어붙이는 소설은 오랜만이다. 짧은데 오래 걸려 읽었다."],
      ["어린 왕자", 5, "나이를 먹을 때마다 다른 문장에 밑줄을 긋게 되는 책."],
    ],
  },
];

// [누가, 누구의, 어떤 책 감상평에] 좋아요
const LIKES: [liker: string, author: string, title: string][] = [
  ["소금빵", "명진", "소년이 온다"], ["새벽독서", "명진", "소년이 온다"], ["문장수집가", "명진", "소년이 온다"],
  ["이과생", "명진", "소년이 온다"], ["느린책갈피", "명진", "스토너"], ["책등지기", "명진", "스토너"],
  ["소금빵", "명진", "스토너"], ["명진", "소금빵", "천 개의 파랑"], ["이과생", "소금빵", "천 개의 파랑"],
  ["문장수집가", "소금빵", "밝은 밤"], ["명진", "소금빵", "밝은 밤"], ["새벽독서", "소금빵", "밝은 밤"],
  ["명진", "새벽독서", "코스모스"], ["이과생", "새벽독서", "코스모스"], ["책등지기", "새벽독서", "코스모스"],
  ["소금빵", "새벽독서", "코스모스"], ["문장수집가", "새벽독서", "코스모스"], ["새벽독서", "이과생", "총 균 쇠"],
  ["명진", "문장수집가", "어린 왕자"], ["소금빵", "문장수집가", "어린 왕자"], ["명진", "느린책갈피", "스토너"],
  ["새벽독서", "문장수집가", "소년이 온다"], ["명진", "이과생", "지구 끝의 온실"],
];
// [팔로우하는 사람, 책장 주인]
const FOLLOWS: [string, string][] = [
  ["명진", "소금빵"], ["명진", "새벽독서"], ["명진", "느린책갈피"], ["소금빵", "명진"], ["소금빵", "문장수집가"],
  ["새벽독서", "이과생"], ["새벽독서", "명진"], ["이과생", "새벽독서"], ["문장수집가", "명진"],
  ["문장수집가", "소금빵"], ["책등지기", "문장수집가"],
];
// [추천한 사람, 책장 주인, 책, 메모, 주인이 이미 꽂기로 했는지]
const RECOMMENDATIONS: [string, string, string, string, boolean][] = [
  ["소금빵", "명진", "천 개의 파랑", "불편한 편의점을 좋아하셨다면 이 책도 마음에 드실 거예요. 느리게 달려도 괜찮다는 이야기입니다.", false],
  ["새벽독서", "명진", "침묵의 봄", "코스모스를 꽂아 두셨길래요. 나란히 읽으면 좋은 책이라 놓고 갑니다.", false],
  ["문장수집가", "소금빵", "소년이 온다", "밝은 밤을 좋아하신다면 꼭 한 번 읽어 보세요. 천천히 읽게 되는 책입니다.", false],
  ["이과생", "새벽독서", "지구 끝의 온실", "과학책만 읽으시는 것 같아서 소설을 한 권 놓고 갑니다. 식물 이야기라 좋아하실 거예요.", true],
];
// 책등 사진이 없는 책에 올려 둔 제보(심사 대기) — [제보한 사람, 책, 사진 색]
const SPINE_SUBMISSIONS: [string, string, [number, number, number]][] = [
  ["명진", "불완전 채식주의자", [126, 178, 196]],
  ["소금빵", "무민은 채식주의자", [222, 96, 74]],
  ["이과생", "채식주의자 (큰글자도서)", [58, 64, 92]],
];

// 시연용 책등 사진: 단색 바탕에 띠 두 줄이 있는 세로로 긴 PNG를 직접 만듭니다.
function spinePng([r, g, b]: [number, number, number], width = 132, height = 1180): Buffer {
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

async function main() {
  const db = getSupabase();
  const must = <T>(result: { data: T; error: { message: string } | null }, what: string): T => {
    if (result.error) throw new Error(`${what}: ${result.error.message}`);
    return result.data;
  };

  const books = must(await db.from("books").select("id,title"), "책 목록 읽기") ?? [];
  if (!books.length) throw new Error("책 목록이 비어 있습니다. 먼저 supabase/seed.sql을 실행하세요.");
  const bookId = (title: string) => {
    const found = books.find((book) => book.title === title);
    if (!found) throw new Error(`seed.sql에 '${title}'이(가) 없습니다.`);
    return Number(found.id);
  };

  const lines = ["# 예시 계정 (git 제외). 시연·채점할 때 이 이메일과 비밀번호로 로그인합니다."];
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
        throw new Error("예시 계정이 이미 있습니다. 새로 만들려면 예시 계정을 지우거나 로컬 DB를 초기화한 뒤 다시 실행하세요.");
      throw created.error;
    }
    userId.set(member.name, created.data.user.id);
    lines.push(`${member.key}_NAME=${member.name}`, `${member.key}_EMAIL=${member.email}`, `${member.key}_PASSWORD=${password}`);
    if (member.admin)
      must(await db.rpc("set_chaekdeung_user_type", { p_user_id: created.data.user.id, p_user_type: "admin" }), "관리자 지정");
  }
  const id = (name: string) => userId.get(name)!;

  for (const member of MEMBERS) {
    must(
      await db.from("shelf_items").insert(
        member.shelf.map(([title, status, foundFrom]) => ({
          user_id: id(member.name),
          book_id: bookId(title),
          status,
          found_from: foundFrom ? id(foundFrom) : null,
          found_from_name: foundFrom ?? "",
        })),
      ),
      `${member.name}의 책장`,
    );
    if (member.reviews?.length)
      must(
        await db.from("reviews").insert(
          member.reviews.map(([title, rating, body]) => ({ user_id: id(member.name), book_id: bookId(title), rating, body })),
        ),
        `${member.name}의 감상평`,
      );
  }

  const reviews = must(await db.from("reviews").select("id,user_id,book_id"), "감상평 읽기") ?? [];
  must(
    await db.from("review_likes").insert(
      LIKES.map(([liker, author, title]) => {
        const review = reviews.find((row) => row.user_id === id(author) && Number(row.book_id) === bookId(title));
        if (!review) throw new Error(`${author}의 '${title}' 감상평이 없습니다.`);
        return { review_id: Number(review.id), user_id: id(liker) };
      }),
    ),
    "좋아요",
  );
  must(
    await db.from("shelf_follows").insert(FOLLOWS.map(([follower, owner]) => ({ follower_id: id(follower), owner_id: id(owner) }))),
    "팔로우",
  );

  // 추천과 결정은 화면에서 누를 때와 같은 DB 함수로 넣어, 규칙 검사를 똑같이 거칩니다.
  for (const [recommender, owner, title, memo, shelved] of RECOMMENDATIONS) {
    const created = must(
      await db.rpc("create_recommendation", {
        p_owner_id: id(owner),
        p_recommender_id: id(recommender),
        p_book_id: bookId(title),
        p_memo: memo,
      }),
      "추천",
    );
    if (shelved)
      must(
        await db.rpc("decide_recommendation", {
          p_recommendation_id: Number(created![0].id),
          p_owner_id: id(owner),
          p_action: "shelve",
        }),
        "추천 꽂기",
      );
  }

  const storage = getSpineStorage();
  for (const [submitter, title, color] of SPINE_SUBMISSIONS) {
    const image = spinePng(color);
    const imagePath = `${bookId(title)}/${randomUUID()}.png`;
    await storage.savePending(imagePath, image, "image/png");
    must(
      await db.from("spine_submissions").insert({
        book_id: bookId(title),
        submitter_id: id(submitter),
        image_path: imagePath,
        width_px: 132,
        height_px: 1180,
      }),
      "책등 사진 제보",
    );
  }

  // 한 명은 '코드로만 보기'로 바꿔, 팔로우 목록의 "비공개" 표시와 코드 입력을 확인할 수 있게 합니다.
  for (const member of MEMBERS.filter((entry) => entry.codeOnly))
    must(await db.rpc("set_chaekdeung_shelf_visibility", { p_user_id: id(member.name), p_visibility: "code" }), "공개 설정");

  writeFileSync(".env.demo-accounts.local", lines.join("\n") + "\n", { mode: 0o600 });
  console.log(`예시 회원 ${MEMBERS.length}명(관리자 1명 포함)과 책장, 감상평, 좋아요, 팔로우, 추천, 책등 사진 제보를 만들었습니다.`);
  console.log("로그인 정보는 server/.env.demo-accounts.local 에 저장했습니다(커밋되지 않습니다).");
}
main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
