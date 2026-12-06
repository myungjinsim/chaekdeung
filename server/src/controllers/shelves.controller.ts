import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/shelves.service";

// 남의 책장: 주소의 :userId는 책장 주인의 회원 ID입니다.
export const shared = asyncHandler<{ userId: string }>(async (req, res) => {
  res.json({ data: await service.getSharedShelf(req.params.userId, req.auth) });
});
export const random = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store").json({ data: await service.getRandomShelf(req.query.exclude, req.auth) });
});
// 책장 찾기: ?q=<닉네임 일부>
export const search = asyncHandler(async (req, res) => {
  res.json({ data: await service.searchShelves(req.query.q, req.auth) });
});
