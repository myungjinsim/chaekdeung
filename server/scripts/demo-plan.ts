// 예시 회원과 책장의 설계도입니다.
// 회원(이름·취향)과 책장마다 남기는 스테디셀러 두세 권은 demo-members.json에 사람이 적어 두었고,
// 나머지 책은 지금의 베스트셀러에서 골라 demo-shelves.json에 적혀 있습니다(npm run seed:plan이 만듦).
//   npm run seed:bestsellers → 예스24 베스트셀러 목록과 책 정보를 받아 supabase/bestsellers.json·seed-books.json에 고정
//   npm run seed:plan        → 그 책들로 책장·감상평·추천을 짜서 scripts/demo-shelves.json에 씀(예스24를 부르지 않음)
//   npm run seed:build       → 책장에 쓰인 책으로 supabase/seed.sql을 씀
//   npm run demo:seed        → 예시 회원과 책장을 DB에 넣음(이미 있으면 npm run demo:reseed)
//
// 책 표기: "#상품번호" = 다 읽음, "~#상품번호" = 읽는 중, "?#상품번호" = 읽을 책. (검색어로 적은 책도 받습니다.)
import { readFileSync } from "node:fs";
import path from "node:path";

export type DemoMember = {
  key: string; // .env.demo-accounts.local 에 쓰는 이름
  email: string;
  name: string;
  taste: string;
  admin?: boolean;
  books: string[];
};
const read = (file: string) => JSON.parse(readFileSync(path.join(__dirname, file), "utf8"));
const base: { members: Omit<DemoMember, "books">[] } = read("demo-members.json");
const plan: {
  shelves: Record<string, string[]>;
  foundFrom: [member: string, book: string, owner: string][];
  reviews: Record<string, [book: string, rating: number, body: string][]>;
  recommendations: [from: string, owner: string, book: string, memo: string, shelved: boolean][];
  spineSubmissions: [member: string, book: string, color: [number, number, number]][];
} = read("demo-shelves.json");

export const MEMBERS: DemoMember[] = base.members.map((member) => ({ ...member, books: plan.shelves[member.name] ?? [] }));

// 남의 책장에서 발견해 꽂은 책: [꽂은 회원, 책, 발견한 책장의 주인]
export const FOUND_FROM = plan.foundFrom;

export const statusOf = (entry: string): "to_read" | "reading" | "done" =>
  entry.startsWith("~")
    ? "reading"
    : entry.startsWith("?")
      ? "to_read"
      : "done";
export const queryOf = (entry: string) => entry.replace(/^[~?]/, "");

// 감상평: 회원마다 다 읽은 책 네 권에 한두 문장. [책, 별점, 글]
// 책 내용을 단정하지 않는, 읽은 사람의 개인적인 소감으로 적습니다(줄거리·인용·사실 주장 없음).
export const REVIEWS = plan.reviews;

// 모은 문장: [회원, 책, 문장, 좋아요를 누른 회원들]
// 실제 책의 문장을 지어내면 틀린 인용이 되므로, 저작권이 끝난 작품(윤동주, 1945년 작고)에서 널리 알려진 구절만 둡니다.
// 그래서 예시는 시읽는밤의 책장 한 권뿐이고, 다른 책장의 문장은 비어 있습니다. 쪽수는 판마다 달라 적지 않습니다.
const YUN_DONGJU = "#140042426"; // 초판본 하늘과 바람과 별과 시(윤동주)
export const QUOTES: [member: string, book: string, body: string, likedBy: string[]][] = [
  [
    "시읽는밤",
    YUN_DONGJU,
    "죽는 날까지 하늘을 우러러\n한 점 부끄럼이 없기를,\n잎새에 이는 바람에도\n나는 괴로워했다.",
    ["문장수집가", "느린책갈피", "명진"],
  ],
  [
    "시읽는밤",
    YUN_DONGJU,
    "별 하나에 추억과\n별 하나에 사랑과\n별 하나에 쓸쓸함과\n별 하나에 동경과\n별 하나에 시와\n별 하나에 어머니, 어머니,",
    ["문장수집가"],
  ],
  ["시읽는밤", YUN_DONGJU, "오늘 밤에도 별이 바람에 스치운다.", []],
];

// 예시 추천: [추천한 사람, 책장 주인, 책, 메모, 주인이 이미 꽂기로 했는지]
export const RECOMMENDATIONS = plan.recommendations;

// 책등 사진이 없는 책에 올려 둔 제보(심사 대기): [제보한 사람, 책, 시연용 사진의 색]
export const SPINE_SUBMISSIONS = plan.spineSubmissions;
