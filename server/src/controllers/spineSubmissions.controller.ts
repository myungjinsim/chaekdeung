import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/spineSubmissions.service";
type IdParams = { id: string };
export const create = asyncHandler(async (req, res) => {
  res
    .status(201)
    .json({ data: await service.createSubmission(req.query.bookId, req.body, req.auth!, req.accessToken!) });
});
export const mine = asyncHandler(async (req, res) => {
  res.json({ data: await service.listMySubmissions(req.auth!, req.accessToken!) });
});
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listSubmissions(req.query.status) });
});
export const image = asyncHandler<IdParams>(async (req, res) => {
  const { bytes, contentType } = await service.readSubmissionImage(req.params.id, req.auth!);
  res
    .set("Content-Type", contentType)
    .set("Cache-Control", "private, no-store")
    .set("Content-Disposition", "inline")
    .send(Buffer.from(bytes));
});
export const approve = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.approveSubmission(req.params.id, req.auth!) });
});
export const reject = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.rejectSubmission(req.params.id, req.body, req.auth!) });
});
export const remove = asyncHandler<IdParams>(async (req, res) => {
  await service.deleteSubmission(req.params.id, req.accessToken!);
  res.status(204).send();
});
