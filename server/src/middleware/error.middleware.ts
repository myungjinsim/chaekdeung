import type { ErrorRequestHandler } from "express";

const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  const error =
    err instanceof Error ? err : new Error("서버 오류가 발생했습니다.");
  let status =
    "statusCode" in error && typeof error.statusCode === "number"
      ? error.statusCode
      : 500;
  let message = error.message;
  // 본문 해석 단계에서 난 오류는 사용자가 이해할 수 있는 말로 바꿉니다.
  const type = "type" in error ? error.type : undefined;
  if (type === "entity.too.large") message = "보낸 내용이 너무 큽니다. 사진은 5MB 이하만 올릴 수 있습니다.";
  else if (type === "entity.parse.failed") message = "요청 본문이 올바른 JSON이 아닙니다.";
  else if (status >= 500 && error.name !== "HttpError") {
    // 예상하지 못한 오류의 내용(내부 경로, DB 메시지 등)은 응답에 싣지 않고 서버 기록에만 남깁니다.
    console.error("[server]", error);
    status = 500;
    message = "서버 오류가 발생했습니다.";
  }
  res
    .status(status)
    .json({
      success: false,
      message,
      error: { message },
    });
};
export default errorHandler;
