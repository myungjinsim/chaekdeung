import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/shelf.service";
type IdParams = { id: string };
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listMyShelf(req.auth!, req.accessToken!, req.query.status) });
});
export const add = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.addToShelf(req.body, req.auth!, req.accessToken!) });
});
export const update = asyncHandler<IdParams>(async (req, res) => {
  res.json({
    data: await service.updateShelfItem(req.params.id, req.body, req.accessToken!),
  });
});
export const remove = asyncHandler<IdParams>(async (req, res) => {
  await service.removeShelfItem(req.params.id, req.accessToken!);
  res.status(204).send();
});
export const code = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store").json({ data: await service.getMyShelfCode(req.auth!, req.accessToken!) });
});
export const rotateCode = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store").json({ data: await service.rotateShelfCode(req.auth!) });
});
export const visibility = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store").json({ data: await service.setShelfVisibility(req.body, req.auth!) });
});
export const shared = asyncHandler<{ code: string }>(async (req, res) => {
  res.set("Cache-Control", "no-store").json({ data: await service.getSharedShelf(req.params.code, req.auth) });
});
export const random = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store").json({ data: await service.getRandomShelf(req.query.exclude, req.auth) });
});
