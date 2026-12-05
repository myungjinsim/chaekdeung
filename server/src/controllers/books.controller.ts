import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/books.service";
type IdParams = { id: string };
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listBooks(req.query) });
});
export const popular = asyncHandler(async (req, res) => {
  res.json({ data: await service.getPopularBooks(req.query.limit) });
});
export const search = asyncHandler(async (req, res) => {
  res.json({ data: await service.searchYes24(req.query.q) });
});
export const get = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.getBookById(req.params.id) });
});
export const update = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.updateBook(req.params.id, req.body, req.accessToken!) });
});
export const remove = asyncHandler<IdParams>(async (req, res) => {
  await service.deleteBook(req.params.id, req.accessToken!);
  res.status(204).send();
});
