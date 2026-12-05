import { jpegSize } from "./jpeg";

export type SniffedImage = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
  width: number;
  height: number;
};

// 파일 이름이나 Content-Type 헤더가 아니라 파일 내용의 앞부분으로 형식을 판별하고 크기를 읽습니다.
// jpeg·png·webp가 아니면 null입니다.
export function sniffImage(data: Uint8Array): SniffedImage | null {
  const jpeg = jpegSize(data);
  if (jpeg) return { mime: "image/jpeg", ext: "jpg", ...jpeg };

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...data.subarray(start, start + length));

  // PNG: 고정 서명 8바이트 뒤 IHDR에 가로·세로가 있습니다.
  if (
    data.length >= 24 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => data[index] === byte) &&
    ascii(12, 4) === "IHDR"
  ) {
    return size("image/png", "png", view.getUint32(16), view.getUint32(20));
  }

  // WebP: RIFF....WEBP 뒤의 조각 종류(VP8/VP8L/VP8X)에 따라 크기 위치가 다릅니다.
  if (data.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8 " && data[23] === 0x9d && data[24] === 0x01 && data[25] === 0x2a)
      return size("image/webp", "webp", view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    if (chunk === "VP8L" && data[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return size("image/webp", "webp", (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    if (chunk === "VP8X")
      return size(
        "image/webp",
        "webp",
        (data[24] | (data[25] << 8) | (data[26] << 16)) + 1,
        (data[27] | (data[28] << 8) | (data[29] << 16)) + 1,
      );
  }
  return null;
}

function size(mime: SniffedImage["mime"], ext: SniffedImage["ext"], width: number, height: number) {
  return width > 0 && height > 0 ? { mime, ext, width, height } : null;
}
