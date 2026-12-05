import type { RequestHandler } from "express";

const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({
    success: false,
    message: "요청한 주소를 찾을 수 없습니다.",
    error: { message: "요청한 주소를 찾을 수 없습니다." },
  });
};

export default notFound;
