import type { Request, RequestHandler } from "express";
import HttpError from "../utils/httpError";

type Options = {
  windowMs: number;
  max: number;
  message: string;
  // 무엇을 기준으로 셀지 정합니다. 기본은 접속 IP입니다.
  key?: (req: Request) => string;
};

// 고정 시간창 방식의 요청 횟수 제한입니다. 서버 한 대의 메모리에만 기록합니다.
// (Render 무료 요금제는 서버가 한 대이므로 충분합니다. 여러 대로 늘리면 공유 저장소가 필요합니다.)
export function rateLimit({ windowMs, max, message, key }: Options): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    // 기록이 계속 쌓이지 않도록 가끔 지난 항목을 지웁니다.
    if (hits.size > 5000) {
      for (const [name, entry] of hits) if (entry.resetAt <= now) hits.delete(name);
    }
    const id = key ? key(req) : (req.ip ?? "unknown");
    let entry = hits.get(id);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(id, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(new HttpError(429, message));
    }
    next();
  };
}

// 로그인한 회원은 계정 기준으로, 아니면 IP 기준으로 셉니다.
export const byUser = (req: Request) => req.auth?.id ?? req.ip ?? "unknown";
