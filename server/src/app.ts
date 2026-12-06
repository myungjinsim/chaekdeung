import express, { type Express } from "express";
import cors from "cors";
import createAuthRouter from "./routes/auth.routes";
import usersRouter from "./routes/users.routes";
import createBooksRouter from "./routes/books.routes";
import createShelfRouter from "./routes/shelf.routes";
import createShelvesRouter from "./routes/shelves.routes";
import createReviewsRouter from "./routes/reviews.routes";
import createQuotesRouter from "./routes/quotes.routes";
import followsRouter from "./routes/follows.routes";
import createRecommendationsRouter from "./routes/recommendations.routes";
import createSpineSubmissionsRouter from "./routes/spineSubmissions.routes";
import { PUBLIC_BUCKET, localUploadRoot, usesLocalStorage } from "./services/storage.service";
import path from "node:path";
import { rateLimit } from "./middleware/rateLimit.middleware";
import notFound from "./middleware/notFound.middleware";
import errorHandler from "./middleware/error.middleware";

export default function createApp(): Express {
  const app = express();
  // Render는 프록시 뒤에서 실행됩니다. 요청 횟수 제한이 프록시가 아니라 실제 접속 IP를 보게 합니다.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  const origins = (
    process.env.CLIENT_URL ?? "http://localhost:5173,http://127.0.0.1:5173"
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: origins,
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: false,
    }),
  );
  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    next();
  });
  app.use(express.json({ limit: "100kb" }));
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  // 전체 API에 느슨한 상한을 두고, 예스24 검색·책 꽂기·추천·사진 올리기에는 라우트마다 더 좁은 제한을 둡니다.
  app.use(
    "/api",
    rateLimit({
      windowMs: 5 * 60_000,
      max: 600,
      message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
    }),
  );
  app.use("/api/auth", createAuthRouter());
  app.use("/api/users", usersRouter);
  app.use("/api/books", createBooksRouter());
  app.use("/api/shelf", createShelfRouter());
  app.use("/api/shelves", createShelvesRouter());
  app.use("/api/reviews", createReviewsRouter());
  app.use("/api/quotes", createQuotesRouter());
  app.use("/api/follows", followsRouter);
  app.use("/api/recommendations", createRecommendationsRouter());
  app.use("/api/spine-submissions", createSpineSubmissionsRouter());
  // 로컬 개발(Storage 없음)에서만: 승인된 책등 사진의 공개 폴더를 내보냅니다.
  // 심사 중인 사진 폴더는 여기에 포함되지 않습니다.
  if (usesLocalStorage())
    app.use(
      `/uploads/${PUBLIC_BUCKET}`,
      express.static(path.join(localUploadRoot(), PUBLIC_BUCKET), { index: false, dotfiles: "deny" }),
    );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
