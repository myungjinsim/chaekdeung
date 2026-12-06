import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import { byUser, rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/quotes.controller";

export default function createQuotesRouter() {
  const router = Router();
  // 문장은 감상평처럼 공개 글입니다. 비회원도 읽을 수 있습니다(?bookId= 또는 ?userId=).
  router.get("/", controller.list);
  // 남기기·지우기·좋아요는 회원만. 본인 문장인지·관리자인지는 RLS 정책이 판단합니다.
  router.use(isAuthenticated);
  const writeLimit = rateLimit({
    windowMs: 60_000,
    max: 40,
    key: byUser,
    message: "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.",
  });
  router.get("/liked", controller.liked);
  router.post("/", writeLimit, controller.create);
  router.delete("/:id", controller.remove);
  router.post("/:id/like", writeLimit, controller.like);
  router.delete("/:id/like", writeLimit, controller.unlike);
  return router;
}
