import { IMAGE_URL, MAX_IMAGE_BYTES, fetchBytes, imagesArePaced, politely } from "./request";
import { jpegSize } from "../utils/jpeg";

// 예스24 이미지 주소와 책등 사진 판별.
export const coverUrl = (goodsNo: number) => `${IMAGE_URL}/${goodsNo}/XL`;
export const thumbnailUrl = (goodsNo: number) => `${IMAGE_URL}/${goodsNo}/L`;
export const spineUrl = (goodsNo: number) => `${IMAGE_URL}/${goodsNo}/SIDE/XL`;

export type ImageProbe = { real: boolean; width: number; height: number; bytes: Uint8Array };
// 예스24는 이미지가 없어도 200과 함께 회색 대체 그림("Noimg")을 줍니다. 그래서 상태 코드만으로는 알 수 없습니다.
export async function probeImage(url: string): Promise<ImageProbe | null> {
  try {
    const fetchImage = () => fetchBytes(url, MAX_IMAGE_BYTES);
    const { status, headers, bytes } = await (imagesArePaced() ? politely(fetchImage) : fetchImage());
    const size = jpegSize(bytes);
    if (status !== 200 || !size) return null;
    const placeholder = /noimg/i.test(headers.get("etag") ?? "");
    return { real: !placeholder, ...size, bytes };
  } catch {
    return null;
  }
}

// 책등 사진 판별: 대체 그림이 아니고, 책등답게 세로로 긴(세로가 가로의 2.5배 이상) JPEG여야 합니다.
// (대체 그림은 420×600 회색, 실제 책등은 26~130×1200 정도였습니다.)
export async function probeSpine(goodsNo: number) {
  const image = await probeImage(spineUrl(goodsNo));
  const hasSpine = Boolean(image?.real && image.height / image.width >= 2.5);
  return { hasSpine, image: hasSpine ? image! : null };
}
