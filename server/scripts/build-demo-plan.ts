// 예시 책장의 설계도를 지금 베스트셀러로 다시 짜는 개발용 명령입니다.
//   npm run seed:plan
// 읽는 것: supabase/bestsellers.json(분야별 베스트셀러에서 고른 책, npm run seed:bestsellers가 만듦),
//          supabase/seed-books.json(책 정보), scripts/demo-members.json(예시 회원과 책장마다 남길 스테디셀러 두세 권).
// 쓰는 것: scripts/demo-shelves.json(책장·발견한 곳·감상평·추천·책등 제보) → demo-plan.ts가 읽습니다.
// 무작위를 쓰지 않고 이름에서 뽑은 값으로 정하므로 몇 번을 실행해도 같은 설계도가 나옵니다.
// 예스24는 부르지 않습니다.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { BookInsert } from "../src/types/database.types";

const HERE = __dirname;
const SUPABASE = path.join(HERE, "..", "..", "supabase");
const seed: { books: Record<string, BookInsert> } = JSON.parse(readFileSync(path.join(SUPABASE, "seed-books.json"), "utf8"));
const lists: { categories: Record<string, { picked: number[] }> } = JSON.parse(readFileSync(path.join(SUPABASE, "bestsellers.json"), "utf8"));
const base: {
  members: { name: string }[];
  steady: Record<string, { goodsNo: number; title: string; rating: number; body: string }[]>;
} = JSON.parse(readFileSync(path.join(HERE, "demo-members.json"), "utf8"));

function hash(value: string) {
  let result = 2166136261;
  for (const char of value) {
    result ^= char.codePointAt(0)!;
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
const bookOf = (goodsNo: number) => seed.books[String(goodsNo)];

// 회원의 취향 → 분야별 베스트셀러에서 고를 권수. 분야 이름은 bestsellers.json의 것과 같습니다.
const SOURCES: Record<string, [category: string, count: number][]> = {
  책등지기: [["종합", 6], ["에세이", 3], ["소설", 3], ["인문", 2], ["예술", 2]],
  명진: [["소설", 10], ["종합", 3], ["에세이", 2]],
  소금빵: [["에세이", 9], ["자기계발", 4], ["종합", 2]],
  새벽독서: [["자연과학", 10], ["인문", 3], ["종합", 2]],
  느린책갈피: [["고전문학", 9], ["소설", 3], ["인문", 2], ["시", 2]],
  이과생: [["자연과학", 8], ["장르소설", 3], ["청소년", 2], ["소설", 2]],
  문장수집가: [["소설", 7], ["시", 4], ["에세이", 4]],
  우주먼지: [["장르소설", 8], ["자연과학", 5], ["만화", 2]],
  글자사이: [["예술", 9], ["인문", 3], ["에세이", 2]],
  시읽는밤: [["시", 9], ["에세이", 3], ["소설", 2]],
  범인은누구: [["장르소설", 10], ["소설", 3], ["만화", 2]],
  생각의숲: [["인문", 10], ["사회 정치", 3], ["역사", 2]],
  만화방주인: [["만화", 11], ["청소년", 3]],
  떠돌이지도: [["여행", 10], ["에세이", 3], ["역사", 2]],
  밥짓는사람: [["가정 살림", 9], ["에세이", 3], ["자기계발", 2]],
  골목산책자: [["예술", 6], ["여행", 4], ["인문", 3], ["역사", 2]],
  필름과바이닐: [["예술", 8], ["에세이", 4], ["소설", 2]],
  보라색연필: [["사회 정치", 8], ["인문", 4], ["에세이", 3]],
  숫자읽는사람: [["경제 경영", 9], ["사회 정치", 3], ["자기계발", 3]],
  이끼관찰자: [["자연과학", 9], ["여행", 3], ["가정 살림", 2]],
  연표덕후: [["역사", 11], ["사회 정치", 2], ["인문", 2]],
  열일곱의서재: [["청소년", 10], ["고전문학", 3], ["만화", 2]],
};
const MAX_SHELF = 19;
// 책등 사진 제보(심사 대기)를 올려 둘 회원과 시연용 사진의 색
const SUBMITTERS: [name: string, color: [number, number, number]][] = [
  ["명진", [126, 178, 196]],
  ["소금빵", [222, 96, 74]],
  ["이과생", [58, 64, 92]],
];

// 감상평: 책 내용을 단정하지 않는, 읽은 사람의 개인적인 소감입니다(줄거리·인용·사실 주장 없음).
const IMPRESSIONS = [
  "출퇴근 지하철에서 조금씩 읽었다. 내릴 역을 한 번 지나쳤다.",
  "서점에서 몇 장 넘겨 보다가 그대로 들고 나왔다. 사길 잘했다.",
  "기대 없이 펼쳤는데 생각보다 오래 붙들고 있었다.",
  "다 읽고 나서 친구에게 바로 빌려줬다. 돌려받으면 한 번 더 읽을 생각이다.",
  "밤에 읽기 시작해서 새벽에 덮었다. 다음 날 조금 피곤했지만 후회는 없다.",
  "한 번에 읽기보다 며칠에 나눠 읽는 편이 나에게는 맞았다.",
  "읽는 동안 메모를 많이 했다. 다시 펼칠 책이다.",
  "유명해서 미뤄 두었는데, 왜 다들 읽는지 알 것 같다.",
  "중간에 한 번 덮었다가 다시 집었다. 뒤로 갈수록 손에서 놓기 어려웠다.",
  "주말 오후를 통째로 썼다. 아깝지 않았다.",
  "내 취향과는 조금 달랐지만 끝까지 읽게 하는 힘이 있었다.",
  "읽고 나서 한동안 다른 책이 손에 잡히지 않았다.",
  "카페에서 읽다가 커피가 다 식었다.",
  "가볍게 읽으려고 골랐는데 생각이 많아졌다.",
  "추천받아 읽었다. 추천해 준 사람에게 고맙다는 말을 전했다.",
  "두 번째 읽는 것인데 처음과는 다른 곳에 밑줄을 긋게 된다.",
  "솔직히 앞부분은 버거웠다. 그래도 끝까지 읽기를 잘했다.",
  "책장을 덮고 산책을 나갔다. 걷는 내내 생각이 났다.",
  "여행 가방에 넣어 갔던 책. 기차 안에서 절반을 읽었다.",
  "잠들기 전에 몇 장씩 읽었다. 한 달이 걸렸지만 그 속도가 좋았다.",
  "읽는 내내 누군가와 이야기하고 싶었다. 독서 모임에 가져갈 생각이다.",
  "표지에 끌려 샀는데 읽어 보니 더 좋았다.",
  "기대가 컸던 만큼은 아니었지만, 몇몇 대목은 오래 기억에 남을 것 같다.",
  "도서관에서 빌려 읽고 결국 한 권 샀다.",
  "한 장씩 아껴 읽었다. 끝나는 게 아쉬웠다.",
  "읽고 나서 책상 위에 한동안 세워 두었다.",
  "어려울 줄 알았는데 의외로 술술 읽혔다.",
  "점심시간마다 조금씩 읽었다. 오후가 조금 달라졌다.",
  "다 읽고 나서 처음 몇 장을 다시 읽었다.",
  "읽다가 몇 번이나 책을 덮고 창밖을 봤다.",
  "선물받은 책이다. 준 사람의 마음을 알 것 같았다.",
  "빨리 읽히는 책은 아니었다. 천천히 읽은 만큼 남는 것이 있었다.",
  "올해 읽은 책 가운데 손에 꼽을 만하다.",
  "기분이 가라앉은 날 읽었는데 조금 가벼워졌다.",
  "생각보다 얇아서 하루 만에 읽었다. 여운은 그보다 길었다.",
  "읽고 나니 같은 지은이의 다른 책이 궁금해졌다.",
  "누군가에게 권하고 싶은데, 누구에게 권할지는 조금 더 생각해 봐야겠다.",
  "절반쯤 읽고 한참 쉬었다가 다시 읽었다. 쉬어 가며 읽어도 좋은 책이다.",
  "밑줄을 긋다 보니 책이 온통 연필 자국이다.",
  "제목만 알던 책을 이제야 읽었다. 숙제를 하나 끝낸 기분이다.",
  "읽는 동안 휴대폰을 덜 보게 됐다. 그것만으로도 고마운 책.",
  "혼자 읽기 아까워서 가족에게도 권했다.",
  "어디서부터 읽어도 괜찮았다. 곁에 두고 가끔 펼친다.",
  "마지막 장을 넘기고 나서도 한참 앉아 있었다.",
  "쉬는 날 침대에서 뒹굴며 읽기 좋았다.",
  "내가 고른 책은 아니었지만 내 책장에 남겨 두기로 했다.",
  "한 번 읽어서는 다 담지 못한 것 같다. 다시 읽을 책 목록에 올렸다.",
  "기대했던 방향은 아니었는데 그래서 더 재미있었다.",
  "오랜만에 책을 읽다가 시간 가는 줄 몰랐다.",
  "비 오는 날 읽었다. 날씨와 잘 어울렸다.",
  "읽으면서 옆 사람에게 자꾸 말을 걸게 됐다.",
  "서두르지 않고 읽었다. 그러길 잘했다.",
  "아직 정리가 안 됐지만, 좋은 책이었다는 것만은 분명하다.",
  "책을 덮고 바로 다음에 읽을 책을 찾아봤다.",
  "가방에 넣고 다니느라 모서리가 다 닳았다.",
  "생일에 스스로에게 선물한 책. 좋은 선물이었다.",
  "한 해를 마무리하며 읽었다. 내년에 다시 읽어 보려 한다.",
  "어릴 때 읽었다면 어땠을까 싶다. 지금 읽어도 늦지 않았다.",
  "읽는 속도가 느린 편인데 이 책은 이틀 만에 읽었다.",
  "덮고 나서 일기를 오랜만에 썼다.",
];
// 추천 메모: [추천하는 회원, 책장 주인, 메모, 주인이 이미 꽂기로 했는지]. 책은 추천하는 회원이 다 읽은 책 가운데 고릅니다.
const MEMOS: [from: string, owner: string, memo: string, shelved: boolean][] = [
  ["소금빵", "명진", "책장을 구경하다가 추천하고 갑니다. 저는 주말 이틀 동안 이 책만 붙들고 있었어요.", false],
  ["새벽독서", "명진", "꽂아 두신 책들과 나란히 두면 잘 어울릴 것 같아서요. 천천히 읽어 보세요.", false],
  ["시읽는밤", "명진", "제가 올해 가장 오래 붙들고 있던 책입니다. 취향이 비슷하신 것 같아 권해요.", false],
  ["문장수집가", "소금빵", "겹치는 책이 많아서 반가웠어요. 이 책도 좋아하실 것 같습니다.", false],
  ["범인은누구", "소금빵", "읽고 나서 누군가에게 꼭 권하고 싶었던 책이에요. 마음 내킬 때 펼쳐 보세요.", false],
  ["열일곱의서재", "소금빵", "가볍게 시작하기 좋은 책이라 권합니다. 저는 출퇴근길에 읽었어요!", false],
  ["우주먼지", "이과생", "책장에 없는 것 같아 추천합니다. 저는 두 번 읽었어요.", false],
  ["느린책갈피", "문장수집가", "요즘 제 주변에서 가장 많이 이야기하는 책이에요. 같이 이야기 나누고 싶어서요.", false],
  ["이끼관찰자", "새벽독서", "취향이 저와 닮으신 것 같아요. 그렇다면 이 책도 분명 마음에 드실 거예요.", false],
  ["생각의숲", "느린책갈피", "오래 곁에 두고 읽는 책입니다. 책장 한쪽에 꽂아 두시면 좋겠어요.", false],
  ["이과생", "새벽독서", "평소 읽으시는 책과 조금 다른 쪽을 권해 봅니다. 의외로 잘 맞으실지도 몰라요.", true],
];

type Entry = { goodsNo: number; status: "done" | "reading" | "to_read"; steady?: boolean };
const names = base.members.map((member) => member.name);
const pool = (category: string) => lists.categories[category]?.picked ?? [];
const shelves = new Map<string, Entry[]>();
const has = (name: string, goodsNo: number) => shelves.get(name)!.some((entry) => entry.goodsNo === goodsNo);

// 1) 책 고르기: 스테디셀러 두세 권 + 취향에 맞는 분야의 베스트셀러. 순위가 높을수록 여러 책장에 겹쳐 꽂힙니다.
for (const name of names) {
  const entries: Entry[] = (base.steady[name] ?? []).map((item) => ({ goodsNo: item.goodsNo, status: "done" as const, steady: true }));
  shelves.set(name, entries);
  for (const [category, count] of SOURCES[name] ?? []) {
    const ranked = pool(category)
      .map((goodsNo, rank) => ({ goodsNo, score: (hash(`${name}/${goodsNo}`) % 100) + rank * 4 }))
      .sort((first, second) => first.score - second.score);
    let taken = 0;
    for (const { goodsNo } of ranked) {
      if (taken >= count) break;
      if (has(name, goodsNo) || !bookOf(goodsNo)) continue;
      entries.push({ goodsNo, status: "to_read" });
      taken += 1;
    }
  }
}
// 2) 아직 아무 책장에도 없는 베스트셀러는 그 분야를 읽는 책장 가운데 가장 빈 곳에 꽂습니다(책장마다 19권까지).
for (const [category, { picked }] of Object.entries(lists.categories)) {
  const readers = names.filter((name) => (SOURCES[name] ?? []).some(([wanted]) => wanted === category));
  for (const goodsNo of picked) {
    if (names.some((name) => has(name, goodsNo)) || !bookOf(goodsNo)) continue;
    const target = readers
      .filter((name) => shelves.get(name)!.length < MAX_SHELF)
      .sort((first, second) => shelves.get(first)!.length - shelves.get(second)!.length || hash(first + goodsNo) - hash(second + goodsNo))[0];
    if (target) shelves.get(target)!.push({ goodsNo, status: "to_read" });
  }
}
// 3) 책등 사진 제보용: 세 회원의 책장에 책등 사진이 없는 책이 한 권은 있게 합니다(없으면 고른 책 가운데서 가져옵니다).
const spineless = Object.values(lists.categories)
  .flatMap((category) => category.picked)
  .filter((goodsNo) => bookOf(goodsNo) && !bookOf(goodsNo).has_spine);
const submissions: [string, string, [number, number, number]][] = [];
const submitted = new Set<number>();
for (const [name, color] of SUBMITTERS) {
  const entries = shelves.get(name)!;
  let entry = entries.find((item) => !bookOf(item.goodsNo).has_spine && !submitted.has(item.goodsNo));
  if (!entry) {
    const goodsNo = [...spineless].sort((first, second) => hash(name + first) - hash(name + second)).find((candidate) => !submitted.has(candidate) && !has(name, candidate));
    if (goodsNo === undefined) continue;
    if (entries.length >= MAX_SHELF) entries.splice(entries.findIndex((item) => !item.steady), 1);
    entry = { goodsNo, status: "to_read" };
    entries.push(entry);
  }
  entry.status = "to_read";
  submitted.add(entry.goodsNo);
  submissions.push([name, `#${entry.goodsNo}`, color]);
}
// 4) 순서와 읽기 상태: 책장 안의 순서는 섞어 두고, 열 권에 여섯 권쯤은 다 읽음, 한두 권은 읽는 중.
for (const name of names) {
  const entries = shelves.get(name)!;
  entries.sort((first, second) => hash(`${name}#${first.goodsNo}`) - hash(`${name}#${second.goodsNo}`));
  const free = entries.filter((entry) => !entry.steady && !submitted.has(entry.goodsNo));
  const ordered = [...free].sort((first, second) => hash(`${first.goodsNo}/${name}`) - hash(`${second.goodsNo}/${name}`));
  const doneCount = Math.max(Math.round(entries.length * 0.6) - entries.filter((entry) => entry.steady).length, 0);
  const readingCount = 1 + (hash(name) % 2);
  ordered.forEach((entry, index) => {
    entry.status = index < doneCount ? "done" : index < doneCount + readingCount ? "reading" : "to_read";
  });
}
const mark = (entry: Entry) => `${entry.status === "reading" ? "~" : entry.status === "to_read" ? "?" : ""}#${entry.goodsNo}`;

// 5) 발견한 곳: 다른 책장에도 있는 책 가운데 한 권씩은 "OO의 책장에서 발견"으로 남깁니다.
const foundFrom: [string, string, string][] = [];
for (const [index, name] of names.entries()) {
  if (index % 2) continue;
  const candidates = shelves
    .get(name)!
    .filter((entry) => !entry.steady)
    .flatMap((entry) => names.filter((other) => other !== name && has(other, entry.goodsNo)).map((owner) => ({ entry, owner })))
    .sort((first, second) => hash(`${name}/${first.owner}/${first.entry.goodsNo}`) - hash(`${name}/${second.owner}/${second.entry.goodsNo}`));
  if (candidates[0]) foundFrom.push([name, `#${candidates[0].entry.goodsNo}`, candidates[0].owner]);
}

// 6) 감상평: 회원마다 다 읽은 책 네 권. 남긴 스테디셀러에는 전에 쓴 글을 그대로 두고, 새 책에는 개인적인 소감을 붙입니다.
const reviews: Record<string, [string, number, string][]> = {};
let line = 0;
for (const name of names) {
  const list: [string, number, string][] = (base.steady[name] ?? []).map((item) => [`#${item.goodsNo}`, item.rating, item.body]);
  const done = shelves
    .get(name)!
    .filter((entry) => entry.status === "done" && !entry.steady)
    .sort((first, second) => hash(`r/${name}/${first.goodsNo}`) - hash(`r/${name}/${second.goodsNo}`));
  for (const entry of done) {
    if (list.length >= 4) break;
    list.push([`#${entry.goodsNo}`, 3 + (hash(`${name}*${entry.goodsNo}`) % 5 === 0 ? 0 : 1 + (hash(`${entry.goodsNo}*${name}`) % 2)), IMPRESSIONS[line % IMPRESSIONS.length]]);
    line += 1;
  }
  reviews[name] = list;
}

// 7) 추천: 추천하는 회원이 다 읽은 책 가운데, 책장 주인의 책장에 없는 책. 같은 책장에 같은 책을 두 번 추천하지 않습니다.
const recommendations: [string, string, string, string, boolean][] = [];
const recommended = new Set<string>();
for (const [from, owner, memo, shelved] of MEMOS) {
  const book = shelves
    .get(from)!
    .filter((entry) => entry.status === "done" && bookOf(entry.goodsNo).has_spine && !has(owner, entry.goodsNo) && !recommended.has(`${owner}/${entry.goodsNo}`))
    .sort((first, second) => hash(`m/${from}/${owner}/${first.goodsNo}`) - hash(`m/${from}/${owner}/${second.goodsNo}`))[0];
  if (!book) continue;
  recommended.add(`${owner}/${book.goodsNo}`);
  recommendations.push([from, owner, `#${book.goodsNo}`, memo, shelved]);
}

const plan = {
  shelves: Object.fromEntries(names.map((name) => [name, shelves.get(name)!.map(mark)])),
  foundFrom,
  reviews,
  recommendations,
  spineSubmissions: submissions,
};
writeFileSync(path.join(HERE, "demo-shelves.json"), JSON.stringify(plan, null, 1) + "\n");

// 요약
const used = new Set([...shelves.values()].flatMap((entries) => entries.map((entry) => entry.goodsNo)));
const sizes = [...shelves.values()].map((entries) => entries.length);
const byCategory = Object.entries(lists.categories).map(([category, { picked }]) => `${category} ${picked.filter((goodsNo) => used.has(goodsNo)).length}`);
const steadyOnly = [...used].filter((goodsNo) => !Object.values(lists.categories).some((category) => category.picked.includes(goodsNo)));
console.log(`책장 ${shelves.size}개 (책장마다 ${Math.min(...sizes)}~${Math.max(...sizes)}권)`);
console.log(`책 ${used.size}권 (책등 사진 있음 ${[...used].filter((goodsNo) => bookOf(goodsNo).has_spine).length}권, 없음 ${[...used].filter((goodsNo) => !bookOf(goodsNo).has_spine).length}권)`);
console.log(`분야별: ${byCategory.join(" · ")} · 스테디셀러 ${steadyOnly.length}`);
console.log(`감상평 ${Object.values(reviews).flat().length}편 · 발견한 곳 ${foundFrom.length}건 · 추천 ${recommendations.length}건 · 책등 제보 ${submissions.length}건`);
