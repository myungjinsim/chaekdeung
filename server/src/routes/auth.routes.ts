import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import * as controller from "../controllers/auth.controller";

export default function createAuthRouter() {
  const router = Router();
  router.get("/providers", controller.createProvidersHandler());
  router.get("/me", isAuthenticated, controller.me);
  return router;
}
