import { Router } from "express";
import { isAuthenticated, optionalAuth } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/shelf.controller";

// 내 책장(/api/shelf): 전부 로그인이 필요합니다. 누구의 행인지는 RLS 정책이 판단합니다.
export function createShelfRouter() {
  const router = Router();
  router.use(isAuthenticated);
  router.get("/", controller.list);
  // 새 책을 꽂으면 서버가 예스24에서 책 정보를 가져올 수 있으므로 횟수를 제한합니다.
  router.post(
    "/",
    rateLimit({
      windowMs: 60_000,
      max: 30,
      key: byUser,
      message: "책을 너무 빠르게 꽂고 있습니다. 잠시 후 다시 시도해 주세요.",
    }),
    controller.add,
  );
  router.put("/:id", controller.update);
  router.delete("/:id", controller.remove);
  return router;
}

// 남의 책장(/api/shelves): 모든 책장은 공개이고, 비회원도 읽기 전용으로 볼 수 있습니다.
// 로그인한 채로 보면 "내가 팔로우했는지"가 함께 옵니다(optionalAuth).
export function createSharedShelfRouter() {
  const router = Router();
  // 첫 화면의 무작위 책장
  router.get("/random", optionalAuth, controller.random);
  // 회원 한 명의 책장(:userId = 책장 주인의 회원 ID)
  router.get("/:userId", optionalAuth, controller.shared);
  return router;
}
