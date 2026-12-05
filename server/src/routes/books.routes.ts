import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/books.controller";

export default function createBooksRouter() {
  const router = Router();
  // 비회원도 볼 수 있는 조회
  router.get("/", controller.list);
  router.get("/popular", controller.popular);
  // 예스24 검색은 회원만, 1분에 20번까지. (책을 꽂을 때만 필요하고, 예스24를 과하게 부르지 않기 위함)
  router.get(
    "/search",
    isAuthenticated,
    rateLimit({
      windowMs: 60_000,
      max: 20,
      key: byUser,
      message: "검색을 너무 자주 했습니다. 잠시 후 다시 시도해 주세요.",
    }),
    controller.search,
  );
  router.get("/:id", controller.get);
  // 책 정보 수정·삭제: Express는 로그인만 확인하고, 관리자인지는 RLS 정책이 판단합니다.
  router.put("/:id", isAuthenticated, controller.update);
  router.delete("/:id", isAuthenticated, controller.remove);
  return router;
}
