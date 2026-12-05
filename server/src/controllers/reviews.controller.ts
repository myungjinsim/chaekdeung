import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/reviews.service";
type IdParams = { id: string };
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listReviews(req.query.bookId) });
});
export const popular = asyncHandler(async (req, res) => {
  res.json({ data: await service.getPopularReviews(req.query.limit) });
});
export const liked = asyncHandler(async (req, res) => {
  res.json({ data: await service.listLikedReviewIds(req.auth!, req.accessToken!) });
});
export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createReview(req.body, req.auth!, req.accessToken!) });
});
export const update = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.updateReview(req.params.id, req.body, req.accessToken!) });
});
export const remove = asyncHandler<IdParams>(async (req, res) => {
  await service.deleteReview(req.params.id, req.accessToken!);
  res.status(204).send();
});
export const like = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.likeReview(req.params.id, req.auth!, req.accessToken!) });
});
export const unlike = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.unlikeReview(req.params.id, req.auth!, req.accessToken!) });
});
