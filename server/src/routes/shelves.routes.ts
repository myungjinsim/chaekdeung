import { Router } from "express";
import { optionalAuth } from "../middleware/auth.middleware";
import * as controller from "../controllers/shelves.controller";

// 남의 책장(/api/shelves): 모든 책장은 공개이고, 비회원도 읽기 전용으로 볼 수 있습니다.
// 로그인한 채로 보면 "내가 팔로우했는지"가 함께 옵니다(optionalAuth).
export default function createShelvesRouter() {
  const router = Router();
  // 첫 화면의 무작위 책장
  router.get("/random", optionalAuth, controller.random);
  // 회원 한 명의 책장(:userId = 책장 주인의 회원 ID)
  router.get("/:userId", optionalAuth, controller.shared);
  return router;
}
