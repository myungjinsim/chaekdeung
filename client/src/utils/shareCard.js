import theme from "../styles/theme.js";
import { fillOf, spineLayout } from "./spine.js";

// 책장 인증하기: 내 책장을 그림 한 장(PNG)으로 만듭니다. 치수와 색은 styles/theme.js의 share에 있습니다.
//   shareLayout  책등마다 그릴 자리를 계산합니다(화면 없이도 계산되므로 테스트할 수 있습니다).
//   renderShareCard  글꼴과 책등 사진을 기다린 뒤 canvas에 그려 PNG로 돌려줍니다.
const { share: C, shelf: S, color, font } = theme;

// 내 책장과 같은 규칙: 다 읽은 책은 실제 책등 사진(없으면 대표색 + 제목), 읽을 책은 무채색 판, 읽는 중은 모래색 판.
function kindOf(item) {
  if (fillOf(item.status) === 100) return item.book.hasSpine && item.book.spineUrl ? "photo" : "color";
  return item.status === "reading" ? "reading" : "plate";
}
const widthOf = (layouts) => layouts.reduce((sum, layout) => sum + layout.width, 0) + S.gap * Math.max(layouts.length - 1, 0);

// 책을 순서 그대로 rows줄에 나눕니다. 줄마다 폭이 비슷해지도록 쌓인 폭을 기준으로 자릅니다.
function splitRows(widths, rows) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const groups = Array.from({ length: rows }, () => []);
  let passed = 0;
  widths.forEach((width, index) => {
    const row = Math.min(rows - 1, Math.floor(((passed + width / 2) / total) * rows));
    groups[row].push(index);
    passed += width;
  });
  return groups.filter((group) => group.length > 0);
}

export function shareLayout(items) {
  const inner = C.width - C.side * 2;
  const base = items.map((item) => spineLayout(item.book));
  const tallest = Math.max(1, ...base.map((layout) => layout.height));
  // 한 줄의 폭이 그림 안쪽 폭(968px)에 맞는 배율. 책이 적어도 가장 높은 책등이 한도를 넘지 않게 합니다.
  const fit = (groups) =>
    Math.min(
      C.maxSpine / tallest,
      ...groups.map((group) => (inner - S.gap * (group.length - 1)) / Math.max(1, group.reduce((sum, index) => sum + base[index].width, 0))),
    );
  // 책이 많아 배율이 너무 작아지면 선반을 한 줄씩 늘립니다.
  let groups = [items.map((_item, index) => index)];
  let scale = fit(groups);
  for (let rows = 2; rows <= C.maxRows && scale < C.minScale; rows++) {
    groups = splitRows(base.map((layout) => layout.width), rows);
    scale = fit(groups);
  }
  // 치수를 정수로 맞추다 보면 몇 px 넘칠 수 있어, 넘치지 않을 때까지 조금씩 줄입니다.
  const at = (ratio) => groups.map((group) => group.map((index) => spineLayout(items[index].book, S.pxPerMm * ratio)));
  let placed = at(scale);
  for (let tries = 0; tries < 40 && placed.some((layouts) => widthOf(layouts) > inner || layouts.some((layout) => layout.height > C.maxSpine)); tries++) {
    scale *= 0.997;
    placed = at(scale);
  }

  // 선반마다: 위 여백 → 책(아래 맞춤, 왼쪽부터) → 선반 선
  let y = 0;
  const rows = placed.map((layouts, row) => {
    const lineY = y + C.top + Math.max(0, ...layouts.map((layout) => layout.height));
    let x = C.side;
    const books = layouts.map((layout, order) => {
      const item = items[groups[row][order]];
      const spot = {
        key: item.id,
        x,
        y: lineY - layout.height,
        width: layout.width,
        height: layout.height,
        fontSize: layout.fontSize,
        ink: layout.ink,
        kind: kindOf(item),
        book: item.book,
      };
      x += layout.width + S.gap;
      return spot;
    });
    y = lineY + C.line;
    return { lineY, books };
  });
  return { width: C.width, height: y + C.foot, scale, rows };
}

// 파일 이름: 책등_OO의책장.png (파일 이름에 쓸 수 없는 글자와 빈칸은 뺍니다)
export function shareFileName(ownerName) {
  const name = String(ownerName ?? "").replace(/[\\/:*?"<>|\s]/g, "");
  return `책등_${name || "나"}의책장.png`;
}

// ── 여기부터는 브라우저에서만 씁니다 ─────────────────────────────────────────
// 책등 사진은 다른 주소(예스24, 사진 보관함)에 있으므로 "다른 곳에서 써도 된다"는 허락을 받는 방식으로 불러옵니다.
// 그래야 canvas를 PNG로 꺼낼 수 있습니다. 받지 못한 사진은 null로 두고 대표색 판으로 그립니다.
function loadPhoto(url) {
  return new Promise((resolve) => {
    const image = new Image();
    const timer = setTimeout(() => resolve(null), C.imageWait);
    const done = (result) => {
      clearTimeout(timer);
      resolve(result);
    };
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = url;
  });
}

// 제목은 책등을 따라 위에서 아래로, 옆으로 눕혀 적습니다(화면의 책등과 같은 모양). 책등 밖으로 넘친 글자는 자릅니다.
function drawTitle(context, spot, ink) {
  context.save();
  context.beginPath();
  context.rect(spot.x, spot.y, spot.width, spot.height);
  context.clip();
  context.translate(spot.x + spot.width / 2, spot.y + Math.round(spot.height * 0.045));
  context.rotate(Math.PI / 2);
  context.font = `700 ${spot.fontSize}px ${font.spine}`;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillStyle = ink;
  context.fillText(spot.book.title, 0, 0);
  context.restore();
}

export function drawShareCard(canvas, layout, ownerName, photos = new Map()) {
  canvas.width = layout.width;
  canvas.height = layout.height;
  const context = canvas.getContext("2d");
  context.fillStyle = color.bg;
  context.fillRect(0, 0, layout.width, layout.height);

  for (const row of layout.rows) {
    for (const spot of row.books) {
      const photo = spot.kind === "photo" ? photos.get(spot.key) : null;
      if (spot.kind === "photo" || spot.kind === "color") {
        context.fillStyle = spot.book.color || color.plate;
        context.fillRect(spot.x, spot.y, spot.width, spot.height);
        if (photo) context.drawImage(photo, spot.x, spot.y, spot.width, spot.height);
        else drawTitle(context, spot, spot.book.color ? spot.ink : color.plateInk);
      } else {
        context.fillStyle = spot.kind === "reading" ? color.plateReading : color.plate;
        context.fillRect(spot.x, spot.y, spot.width, spot.height);
        context.strokeStyle = color.plateLine;
        context.lineWidth = 1;
        context.strokeRect(spot.x + 0.5, spot.y + 0.5, spot.width - 1, spot.height - 1);
        drawTitle(context, spot, color.plateInk);
      }
    }
    context.fillStyle = color.ink;
    context.fillRect(0, row.lineY, layout.width, C.line);
  }

  // 마지막 선 아래: 왼쪽에 책장 이름, 오른쪽 끝에 "책등"
  const textY = layout.height - C.foot + C.textOffset;
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.fillStyle = color.ink;
  context.font = `400 ${C.nameSize}px ${font.title}`;
  context.fillText(`${ownerName}의 책장`, C.side, textY);
  context.textAlign = "right";
  context.fillStyle = color.muted;
  context.font = `400 ${C.brandSize}px ${font.title}`;
  context.fillText("책등", layout.width - C.side, textY);
}

// 내 책장을 그림으로 만들어 PNG(Blob)로 돌려줍니다.
export async function renderShareCard(items, ownerName) {
  const layout = shareLayout(items);
  // 글꼴이 다 불러와진 뒤에 그립니다(그 전에 그리면 다른 글꼴로 그려집니다).
  if (document.fonts) {
    const text = `${ownerName}의 책장 책등 ${items.map((item) => item.book.title).join("")}`;
    await Promise.all([
      document.fonts.load(`700 ${C.brandSize}px ${font.spine}`, text),
      document.fonts.load(`400 ${C.nameSize}px ${font.title}`, text),
    ]).catch(() => {});
    await document.fonts.ready;
  }
  const spots = layout.rows.flatMap((row) => row.books).filter((spot) => spot.kind === "photo");
  const photos = new Map(await Promise.all(spots.map(async (spot) => [spot.key, await loadPhoto(spot.book.spineUrl)])));
  const canvas = document.createElement("canvas");
  drawShareCard(canvas, layout, ownerName, photos);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("그림을 만들지 못했습니다."))), "image/png");
  });
}

// 그림을 PNG 파일로 내려받습니다(휴대폰에서도 같은 방식이고, 미리보기 그림을 길게 눌러 저장할 수도 있습니다).
export function saveShareCard(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), C.keepFile);
}
