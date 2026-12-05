import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import * as controller from "../controllers/follows.controller";
// 팔로우는 회원만. 누구의 팔로우인지는 RLS 정책이 판단합니다(본인 것만 추가·삭제·조회).
const router = Router();
router.use(isAuthenticated);
router.get("/", controller.list);
router.post("/", controller.follow);
router.delete("/:id", controller.unfollow);
export default router;
