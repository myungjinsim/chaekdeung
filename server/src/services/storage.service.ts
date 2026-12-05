import { promises as fs } from "node:fs";
import path from "node:path";
import { getSupabase } from "../config/supabase";
import HttpError from "../utils/httpError";

// 책등 사진 저장소.
//   심사 중(pending) 사진 : 비공개 보관소. 서버가 권한을 확인한 뒤에만 내보냅니다.
//   승인된 사진          : 공개 보관소. 누구나 주소로 볼 수 있습니다.
// 배포에서는 Supabase Storage(버킷 spine-submissions / spines)를 쓰고,
// Storage가 없는 로컬 개발에서는 같은 모양의 함수로 디스크(server/.uploads)에 저장합니다.
// STORAGE_DRIVER=local 일 때만 디스크를 씁니다(기본값은 supabase).
export interface SpineStorage {
  savePending(imagePath: string, bytes: Uint8Array, contentType: string): Promise<void>;
  readPending(imagePath: string): Promise<Uint8Array | null>;
  removePending(imagePath: string): Promise<void>;
  // 심사 중 사진을 공개 보관소로 복사하고 공개 주소를 돌려줍니다.
  publish(imagePath: string, contentType: string): Promise<string>;
  unpublish(imagePath: string): Promise<void>;
}

export const PENDING_BUCKET = "spine-submissions";
export const PUBLIC_BUCKET = "spines";
// 경로는 서버가 만든 "<책 번호>/<UUID>.<확장자>"만 허용합니다(../ 같은 경로 조작 차단).
const IMAGE_PATH = /^\d+\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
export function assertImagePath(imagePath: string) {
  if (!IMAGE_PATH.test(imagePath)) throw new HttpError(400, "사진 경로가 올바르지 않습니다.");
}
export const contentTypeOf = (imagePath: string) =>
  ({ jpg: "image/jpeg", png: "image/png", webp: "image/webp" })[imagePath.split(".").pop() as "jpg" | "png" | "webp"] ??
  "application/octet-stream";

export const localUploadRoot = () => path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"));

const localStorage: SpineStorage = {
  async savePending(imagePath, bytes) {
    const file = path.join(localUploadRoot(), PENDING_BUCKET, imagePath);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, bytes, { flag: "wx" });
  },
  async readPending(imagePath) {
    try {
      return await fs.readFile(path.join(localUploadRoot(), PENDING_BUCKET, imagePath));
    } catch {
      return null;
    }
  },
  async removePending(imagePath) {
    await fs.rm(path.join(localUploadRoot(), PENDING_BUCKET, imagePath), { force: true });
  },
  async publish(imagePath) {
    const target = path.join(localUploadRoot(), PUBLIC_BUCKET, imagePath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(path.join(localUploadRoot(), PENDING_BUCKET, imagePath), target);
    const base = (process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(/\/$/, "");
    return `${base}/uploads/${PUBLIC_BUCKET}/${imagePath}`;
  },
  async unpublish(imagePath) {
    await fs.rm(path.join(localUploadRoot(), PUBLIC_BUCKET, imagePath), { force: true });
  },
};

const failed = () => new HttpError(503, "사진 저장소 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.");
const supabaseStorage: SpineStorage = {
  async savePending(imagePath, bytes, contentType) {
    const { error } = await getSupabase()
      .storage.from(PENDING_BUCKET)
      .upload(imagePath, bytes, { contentType, upsert: false });
    if (error) throw failed();
  },
  async readPending(imagePath) {
    const { data, error } = await getSupabase().storage.from(PENDING_BUCKET).download(imagePath);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  },
  async removePending(imagePath) {
    await getSupabase().storage.from(PENDING_BUCKET).remove([imagePath]);
  },
  async publish(imagePath, contentType) {
    const bytes = await this.readPending(imagePath);
    if (!bytes) throw new HttpError(409, "제보한 사진 파일을 찾을 수 없습니다.");
    const { error } = await getSupabase()
      .storage.from(PUBLIC_BUCKET)
      .upload(imagePath, bytes, { contentType, upsert: true });
    if (error) throw failed();
    return getSupabase().storage.from(PUBLIC_BUCKET).getPublicUrl(imagePath).data.publicUrl;
  },
  async unpublish(imagePath) {
    await getSupabase().storage.from(PUBLIC_BUCKET).remove([imagePath]);
  },
};

export const usesLocalStorage = () => process.env.STORAGE_DRIVER === "local";

// 경로 검사를 한 곳에서 하도록 실제 저장소를 감쌉니다.
export function getSpineStorage(): SpineStorage {
  const driver = usesLocalStorage() ? localStorage : supabaseStorage;
  return {
    savePending: (imagePath, bytes, contentType) => (assertImagePath(imagePath), driver.savePending(imagePath, bytes, contentType)),
    readPending: (imagePath) => (assertImagePath(imagePath), driver.readPending(imagePath)),
    removePending: (imagePath) => (assertImagePath(imagePath), driver.removePending(imagePath)),
    publish: (imagePath, contentType) => (assertImagePath(imagePath), driver.publish(imagePath, contentType)),
    unpublish: (imagePath) => (assertImagePath(imagePath), driver.unpublish(imagePath)),
  };
}
