import express from "express";
import request from "supertest";
import { deflateSync } from "node:zlib";
import { encode } from "jpeg-js";
import { rateLimit } from "../src/middleware/rateLimit.middleware";
import errorHandler from "../src/middleware/error.middleware";
import { PALETTE, dominantColor, fallbackColor, spineColor } from "../src/utils/color";
import { sniffImage } from "../src/utils/image";
import { jpegSize } from "../src/utils/jpeg";
import TtlCache from "../src/utils/ttlCache";
import { assertImagePath, contentTypeOf } from "../src/services/storage.service";

describe("요청 횟수 제한", () => {
  const appWith = (max: number, windowMs = 60_000) => {
    const app = express();
    app.get("/", rateLimit({ windowMs, max, message: "너무 많습니다." }), (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);
    return app;
  };
  test("정해진 횟수까지는 통과하고, 넘으면 429와 다시 시도할 시간을 알려 준다", async () => {
    const app = appWith(3);
    for (let index = 0; index < 3; index++) expect((await request(app).get("/")).status).toBe(200);
    const blocked = await request(app).get("/");
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe("너무 많습니다.");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });
  test("시간이 지나면 다시 받는다", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
    try {
      const app = appWith(1, 1000);
      expect((await request(app).get("/")).status).toBe(200);
      expect((await request(app).get("/")).status).toBe(429);
      jest.advanceTimersByTime(1100);
      expect((await request(app).get("/")).status).toBe(200);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("짧은 캐시", () => {
  test("같은 키는 한 번만 실행하고, 동시에 온 요청은 결과를 나눠 쓰며, 실패는 기억하지 않는다", async () => {
    const cache = new TtlCache<number>(60_000);
    const load = jest.fn().mockResolvedValue(1);
    expect(await Promise.all([cache.get("a", load), cache.get("a", load)])).toEqual([1, 1]);
    expect(await cache.get("a", load)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    const failing = jest.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(2);
    await expect(cache.get("b", failing)).rejects.toThrow("x");
    expect(await cache.get("b", failing)).toBe(2);
  });
  test("오래된 항목부터 버려 정해진 개수를 넘지 않는다", async () => {
    const cache = new TtlCache<string>(60_000, 2);
    for (const key of ["a", "b", "c"]) await cache.get(key, async () => key);
    const reload = jest.fn().mockResolvedValue("again");
    expect(await cache.get("c", reload)).toBe("c");
    expect(await cache.get("a", reload)).toBe("again");
  });
});

// 시험용 그림 만들기
const solid = (width: number, height: number, rgb: [number, number, number]) => {
  const data = Buffer.alloc(width * height * 4);
  for (let index = 0; index < data.length; index += 4) data.set([...rgb, 255], index);
  return data;
};
const jpeg = (width: number, height: number) => encode({ data: solid(width, height, [9, 9, 9]), width, height }, 80).data;
function png(width: number, height: number) {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc((width * 3 + 1) * height))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function webpVp8x(width: number, height: number) {
  const data = Buffer.alloc(30);
  data.write("RIFF", 0);
  data.write("WEBP", 8);
  data.write("VP8X", 12);
  data.writeUIntLE(width - 1, 24, 3);
  data.writeUIntLE(height - 1, 27, 3);
  return data;
}

describe("그림 파일 판별", () => {
  test("JPEG 머리에서 가로·세로를 읽고, JPEG가 아니면 null이다", () => {
    expect(jpegSize(jpeg(127, 1200))).toEqual({ width: 127, height: 1200 });
    expect(jpegSize(Buffer.from("GIF89a..."))).toBeNull();
    expect(jpegSize(jpeg(40, 40).subarray(0, 12))).toBeNull();
  });
  test("형식은 파일 이름이 아니라 내용으로 판별한다(jpeg·png·webp)", () => {
    expect(sniffImage(jpeg(60, 600))).toEqual({ mime: "image/jpeg", ext: "jpg", width: 60, height: 600 });
    expect(sniffImage(png(120, 1100))).toEqual({ mime: "image/png", ext: "png", width: 120, height: 1100 });
    expect(sniffImage(webpVp8x(90, 900))).toEqual({ mime: "image/webp", ext: "webp", width: 90, height: 900 });
  });
  test.each([
    ["HTML", Buffer.from("<html><script>alert(1)</script></html>")],
    ["SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')],
    ["GIF", Buffer.from("GIF89a\x01\x00\x01\x00")],
    ["실행 파일", Buffer.from([0x4d, 0x5a, 0x90, 0x00])],
    ["빈 파일", Buffer.alloc(0)],
  ])("%s은(는) 그림으로 받지 않는다", (_name, bytes) => {
    expect(sniffImage(bytes)).toBeNull();
  });
  test("저장 경로는 서버가 만든 모양만 허용한다", () => {
    expect(() => assertImagePath("38/0b6f1f4e-2a57-4c1d-9b1e-5d0d6c3c1a2b.png")).not.toThrow();
    for (const bad of ["../secret.png", "38/../../etc/passwd", "38/name.png", "/38/0b6f1f4e-2a57-4c1d-9b1e-5d0d6c3c1a2b.png", "38/0b6f1f4e-2a57-4c1d-9b1e-5d0d6c3c1a2b.svg", ""])
      expect(() => assertImagePath(bad)).toThrow(expect.objectContaining({ statusCode: 400 }));
    expect(contentTypeOf("1/x.webp")).toBe("image/webp");
  });
});

describe("책등 색", () => {
  // 위 70%는 검정, 아래 30%는 주황인 그림
  const twoTone = () => {
    const width = 40;
    const height = 200;
    const data = solid(width, height, [6, 6, 6]);
    for (let y = 140; y < height; y++) for (let x = 0; x < width; x++) data.set([240, 130, 10, 255], (y * width + x) * 4);
    return { data, width, height };
  };
  test("책등 사진에서는 가장 넓은 색을 그대로 쓴다(검정 책등은 검정)", () => {
    const { data, width, height } = twoTone();
    expect(spineColor(data, width, height)).toBe("#060606");
    expect(spineColor(solid(10, 100, [255, 255, 255]), 10, 100)).toBe("#ffffff");
  });
  test("표지에서는 무채색을 빼고 눈에 띄는 색을 고르며, 그런 색이 없으면 null이다", () => {
    const { data, width, height } = twoTone();
    expect(dominantColor(data, width, height)).toBe("#f0820a");
    expect(dominantColor(solid(20, 20, [250, 250, 250]), 20, 20)).toBeNull();
    expect(dominantColor(solid(20, 20, [128, 128, 128]), 20, 20)).toBeNull();
  });
  test("정해 둔 색은 같은 책에 늘 같은 값이고 모두 #rrggbb 형식이다", () => {
    expect(fallbackColor(108422348)).toBe(fallbackColor("108422348"));
    expect(PALETTE).toContain(fallbackColor(1));
    for (const color of PALETTE) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });
});
