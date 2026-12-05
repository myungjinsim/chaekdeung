import { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/recommendations.controller";

export default function createRecommendationsRouter() {
  const router = Router();
  router.use(isAuthenticated);
  // 추천 놓고 가기: 남의 책장에 글(메모)을 남기는 일이라 10분에 10번까지만 받습니다.
  router.post(
    "/",
    rateLimit({
      windowMs: 10 * 60_000,
      max: 10,
      key: byUser,
      message: "추천을 너무 자주 보냈습니다. 잠시 후 다시 시도해 주세요.",
    }),
    controller.create,
  );
  router.get("/received", controller.received);
  router.get("/sent", controller.sent);
  // 꽂기·돌려보내기: 책장 주인만. 주인이 맞는지는 DB 함수가 검증한 계정 ID로 확인합니다.
  router.post("/:id/shelve", controller.shelve);
  router.post("/:id/return", controller.giveBack);
  // 거두기(쓴 사람, 대기 중) 또는 삭제(관리자): RLS 정책이 판단합니다.
  router.delete("/:id", controller.remove);
  // 관리자: 전체 목록, 메모 수정
  router.get("/", requireAdmin, controller.list);
  router.put("/:id", requireAdmin, controller.updateMemo);
  return router;
}
