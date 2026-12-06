import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/shelf.controller";

// 내 책장(/api/shelf): 전부 로그인이 필요합니다. 누구의 행인지는 RLS 정책이 판단합니다.
export default function createShelfRouter() {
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
  // 책 순서 바꾸기(책장 전체의 순서를 한 번에). "/:id"보다 먼저 두어야 "order"가 책 번호로 읽히지 않습니다.
  router.put("/order", controller.reorder);
  router.put("/:id", controller.update);
  router.delete("/:id", controller.remove);
  return router;
}
