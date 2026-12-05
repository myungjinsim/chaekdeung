// "내 책장 만들기" 흐름이 어디까지 왔는지 이 브라우저에 기억합니다.
//   name  : 이름 정하기(1/3)
//   books : 첫 책 꽂기(2/3)와 꽂은 뒤 한 번 뜨는 안내(3/3)
//   done  : 끝남
// 서버에는 따로 저장하지 않습니다. 기억해 둔 것이 없으면, 방금 가입했고(30분 이내) 책장이 비어 있는 회원에게만 흐름을 시작합니다.
const KEY = (userId) => `chaekdeung:onboarding:${userId}`;
const RECENT_MS = 30 * 60_000;

export function savedStep(user) {
  try {
    return localStorage.getItem(KEY(user.id));
  } catch {
    return "done";
  }
}
export function saveStep(user, step) {
  try {
    localStorage.setItem(KEY(user.id), step);
  } catch {
    /* 저장할 수 없는 환경에서는 안내를 건너뜁니다. */
  }
}
export function firstStep(user, shelfIsEmpty) {
  const recent = Date.now() - new Date(user.createdAt).getTime() < RECENT_MS;
  return recent && shelfIsEmpty ? "name" : "done";
}
