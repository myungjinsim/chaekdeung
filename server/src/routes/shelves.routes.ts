import { Router } from "express";
import { optionalAuth } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/shelves.controller";

// 남의 책장(/api/shelves): 모든 책장은 공개이고, 비회원도 읽기 전용으로 볼 수 있습니다.
// 로그인한 채로 보면 "내가 팔로우했는지"가 함께 옵니다(optionalAuth).
export default function createShelvesRouter() {
  const router = Router();
  // 책장 찾기(?q=닉네임 일부). 글자를 칠 때마다 찾으므로 넉넉하게, 그래도 훑어 가기는 어렵게 1분에 40번까지.
  const searchLimit = rateLimit({
    windowMs: 60_000,
    max: 40,
    key: byUser,
    message: "책장을 너무 자주 찾고 있습니다. 잠시 후 다시 시도해 주세요.",
  });
  router.get("/", optionalAuth, searchLimit, controller.search);
  // 첫 화면의 무작위 책장
  router.get("/random", optionalAuth, controller.random);
  // 회원 한 명의 책장(:userId = 책장 주인의 회원 ID)
  router.get("/:userId", optionalAuth, controller.shared);
  return router;
}
