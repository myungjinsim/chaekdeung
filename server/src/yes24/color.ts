import { decode } from "jpeg-js";
// 책의 대표색을 정하는 도구입니다(책등 사진이 없을 때의 "만든 책등"과 눕힌 추천 책의 색).
//   - 책등 사진이 있는 책: 사진에서 가장 넓은 색을 그대로 씁니다(검정·흰색 책등도 그대로).
//   - 책등 사진이 없는 책: 표지에서 가장 눈에 띄는 색을 고르고, 표지가 무채색이면 정해 둔 색 가운데 하나를 씁니다.

// 표지가 흰색·회색뿐인 책에 쓰는 색. "다 읽음"이 무채색으로 보이지 않게 모두 채도가 있습니다.
export const PALETTE = [
  "#d9432f",
  "#2f6fde",
  "#e8b931",
  "#f26a1b",
  "#1f8a70",
  "#7b4a3f",
  "#e88fb0",
  "#5b4bc4",
  "#0f766e",
  "#b23a48",
];

// 같은 책은 언제나 같은 색이 나오도록 번호(또는 제목)로 고릅니다.
export function fallbackColor(seed: number | string): string {
  let hash = 2166136261;
  for (const char of String(seed)) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 16777619);
  }
  return PALETTE[(hash >>> 0) % PALETTE.length];
}

const hex = (value: number) => Math.round(value).toString(16).padStart(2, "0");

type Bucket = { count: number; r: number; g: number; b: number; saturation: number };

// 화소를 색 구간(채널마다 16단계)으로 나눠 셉니다. keep가 false를 돌려주는 화소는 세지 않습니다.
function countColors(
  pixels: Uint8Array,
  width: number,
  height: number,
  keep: (lightness: number, saturation: number) => boolean,
) {
  const buckets = new Map<number, Bucket>();
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 12000)));
  let total = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const index = (y * width + x) * 4;
      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];
      total += 1;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const lightness = (max + min) / 510;
      const saturation = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
      if (!keep(lightness, saturation)) continue;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0, saturation: 0 };
      bucket.count += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.saturation += saturation;
      buckets.set(key, bucket);
    }
  }
  return { buckets, total };
}
const average = (bucket: Bucket) =>
  `#${hex(bucket.r / bucket.count)}${hex(bucket.g / bucket.count)}${hex(bucket.b / bucket.count)}`;

// 책등 사진의 바탕색: 가장 넓은 면적을 차지하는 색을 그대로 돌려줍니다(무채색 포함).
export function spineColor(pixels: Uint8Array, width: number, height: number): string | null {
  const { buckets } = countColors(pixels, width, height, () => true);
  let best: Bucket | null = null;
  for (const bucket of buckets.values()) if (!best || bucket.count > best.count) best = bucket;
  return best ? average(best) : null;
}

// 표지의 대표색: 뚜렷한(채도가 있는) 색 가운데 가장 눈에 띄는 것. 그런 색이 없으면 null.
export function dominantColor(pixels: Uint8Array, width: number, height: number): string | null {
  // 흰 바탕, 검은 글씨, 회색은 후보에서 뺍니다.
  const { buckets, total } = countColors(
    pixels,
    width,
    height,
    (lightness, saturation) => lightness <= 0.92 && lightness >= 0.1 && saturation >= 0.22,
  );
  let best: { score: number; bucket: Bucket } | null = null;
  for (const bucket of buckets.values()) {
    // 표지의 3% 이상을 차지하는 색만 인정합니다(작은 장식 색 제외).
    if (bucket.count / total < 0.03) continue;
    const score = bucket.count * (0.4 + bucket.saturation / bucket.count);
    if (!best || score > best.score) best = { score, bucket };
  }
  return best ? average(best.bucket) : null;
}

// JPEG 그림 한 장에서 색을 뽑습니다. 그림을 풀 수 없으면 null.
export function colorOfJpeg(bytes: Uint8Array, pick: typeof dominantColor): string | null {
  try {
    const decoded = decode(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      maxResolutionInMP: 6,
      maxMemoryUsageInMB: 96,
    });
    return pick(decoded.data, decoded.width, decoded.height);
  } catch {
    return null;
  }
}
