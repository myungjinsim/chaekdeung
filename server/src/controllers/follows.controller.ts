import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/follows.service";
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listFollowedShelves(req.auth!) });
});
export const follow = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.follow(req.body, req.auth!, req.accessToken!) });
});
export const unfollow = asyncHandler<{ id: string }>(async (req, res) => {
  await service.unfollow(req.params.id, req.auth!, req.accessToken!);
  res.status(204).send();
});
