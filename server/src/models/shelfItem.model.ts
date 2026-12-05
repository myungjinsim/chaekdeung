import type { ReviewRow, ShelfItemRow, ShelfStatus } from "../types/database.types";
import type Book from "./book.model";

export type ShelfReview = {
  id: number;
  body: string;
  rating: number | null;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
};
// 추천을 받아 꽂은 책이면 누가 추천했는지. 메모는 책장 주인에게만 채워 보냅니다.
export type RecommendedBy = { name: string; memo?: string };

export function shelfReview(
  row: Pick<ReviewRow, "id" | "body" | "rating" | "like_count" | "created_at" | "updated_at"> | null | undefined,
): ShelfReview | null {
  if (!row) return null;
  return {
    id: Number(row.id),
    body: row.body,
    rating: row.rating,
    likeCount: Number(row.like_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// 책장에 꽂힌 책 한 권: 꽂은 기록 + 책 + (있으면) 그 책에 쓴 감상평
export default class ShelfItem {
  id: number;
  status: ShelfStatus;
  addedAt: string;
  finishedAt: string | null;
  book: Book;
  review: ShelfReview | null;
  recommendedBy: RecommendedBy | null;
  // 남의 책장에서 발견해 꽂은 책이면 그 책장 주인의 닉네임(본인 책장을 볼 때만 채웁니다).
  foundFrom: { name: string } | null = null;

  constructor(
    row: Pick<ShelfItemRow, "id" | "status" | "added_at" | "finished_at">,
    book: Book,
    review: ShelfReview | null = null,
    recommendedBy: RecommendedBy | null = null,
  ) {
    this.id = Number(row.id);
    this.status = row.status;
    this.addedAt = row.added_at;
    this.finishedAt = row.finished_at;
    this.book = book;
    this.review = review;
    this.recommendedBy = recommendedBy;
  }
}
