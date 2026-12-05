import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/recommendations.service";
type IdParams = { id: string };
export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createRecommendation(req.body, req.auth!) });
});
export const received = asyncHandler(async (req, res) => {
  res.json({ data: await service.listReceived(req.auth!, req.accessToken!) });
});
export const sent = asyncHandler(async (req, res) => {
  res.json({ data: await service.listSent(req.auth!, req.accessToken!) });
});
export const shelve = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.decideRecommendation(req.params.id, "shelve", req.auth!) });
});
export const giveBack = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.decideRecommendation(req.params.id, "return", req.auth!) });
});
export const remove = asyncHandler<IdParams>(async (req, res) => {
  await service.deleteRecommendation(req.params.id, req.accessToken!);
  res.status(204).send();
});
export const list = asyncHandler(async (_req, res) => {
  res.json({ data: await service.listAllRecommendations() });
});
export const updateMemo = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.updateMemo(req.params.id, req.body, req.accessToken!) });
});
