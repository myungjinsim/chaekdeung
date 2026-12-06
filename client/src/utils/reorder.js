// 책 순서 바꾸기에 쓰는 계산입니다(화면과 무관한 순수 함수라 테스트하기 쉽습니다).

// key를 toIndex번째 자리로 옮긴 새 목록을 돌려줍니다(없는 key면 그대로).
export function moveKey(keys, key, toIndex) {
  const from = keys.indexOf(key);
  if (from < 0) return keys;
  const rest = keys.filter((other) => other !== key);
  const index = Math.min(Math.max(toIndex, 0), rest.length);
  return [...rest.slice(0, index), key, ...rest.slice(index)];
}

// 집은 책을 뺀 나머지 책들을 빈틈없이 붙였을 때 각 책의 가운데 x좌표를 구합니다.
// 끄는 동안 이 값은 변하지 않으므로, 자리를 내주며 움직이는 책 때문에 판정이 흔들리지 않습니다.
export function packedCenters(keys, widthOf, { start = 0, gap = 0 } = {}) {
  let x = start;
  return keys.map((key) => {
    const width = widthOf(key);
    const center = x + width / 2;
    x += width + gap;
    return center;
  });
}

// 집은 책의 가운데가 centers 가운데 몇 개를 지났는지 = 놓았을 때 들어갈 자리(0부터).
export function dropIndex(centers, draggedCenter) {
  let index = 0;
  while (index < centers.length && centers[index] < draggedCenter) index += 1;
  return index;
}

// 두 목록의 순서가 같은지
export const sameOrder = (first, second) => first.length === second.length && first.every((key, index) => key === second[index]);
