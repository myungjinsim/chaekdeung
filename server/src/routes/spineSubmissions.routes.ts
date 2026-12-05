import express, { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/spineSubmissions.controller";
import { MAX_IMAGE_BYTES } from "../services/spineSubmissions.service";

export default function createSpineSubmissionsRouter() {
  const router = Router();
  router.use(isAuthenticated);
  // 사진 올리기: 사진 파일 자체를 요청 본문으로 받습니다(5MB 초과는 본문을 읽는 단계에서 거절).
  // 로그인과 횟수 제한을 먼저 확인한 뒤에 본문을 읽습니다.
  router.post(
    "/",
    rateLimit({
      windowMs: 10 * 60_000,
      max: 10,
      key: byUser,
      message: "사진을 너무 자주 올렸습니다. 잠시 후 다시 시도해 주세요.",
    }),
    express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: MAX_IMAGE_BYTES }),
    controller.create,
  );
  router.get("/mine", controller.mine);
  // 사진 보기: 제보자 본인 또는 관리자만(서비스에서 확인)
  router.get("/:id/image", controller.image);
  // 취소(제보자, 대기 중) 또는 삭제(관리자): RLS 정책이 판단합니다.
  router.delete("/:id", controller.remove);
  // 관리자: 전체 목록, 승인, 반려
  router.use(requireAdmin);
  router.get("/", controller.list);
  router.post("/:id/approve", controller.approve);
  router.put("/:id", controller.reject);
  return router;
}
