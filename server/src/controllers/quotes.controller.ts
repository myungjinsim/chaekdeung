import asyncHandler from "../utils/asyncHandler";
import HttpError from "../utils/httpError";
import * as service from "../services/quotes.service";
type IdParams = { id: string };
// 문장 목록: ?bookId= 는 그 책에서 모인 문장, ?userId= 는 그 회원이 모은 문장입니다(둘 중 하나만).
export const list = asyncHandler(async (req, res) => {
  const { bookId, userId } = req.query;
  if ((bookId === undefined) === (userId === undefined)) throw new HttpError(400, "bookId와 userId 가운데 하나를 입력하세요.");
  if (bookId !== undefined) {
    res.json({ data: await service.listQuotesOfBook(bookId) });
    return;
  }
  const { owner, quotes } = await service.listQuotesOfUser(userId);
  res.json({ data: quotes, owner });
});
export const liked = asyncHandler(async (req, res) => {
  res.json({ data: await service.listLikedQuoteIds(req.auth!, req.accessToken!) });
});
export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createQuote(req.body, req.auth!, req.accessToken!) });
});
export const remove = asyncHandler<IdParams>(async (req, res) => {
  await service.deleteQuote(req.params.id, req.accessToken!);
  res.status(204).send();
});
export const like = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.likeQuote(req.params.id, req.auth!, req.accessToken!) });
});
export const unlike = asyncHandler<IdParams>(async (req, res) => {
  res.json({ data: await service.unlikeQuote(req.params.id, req.auth!, req.accessToken!) });
});
