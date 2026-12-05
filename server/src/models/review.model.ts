import type { ReviewRow } from "../types/database.types";

// 감상평. 글쓴이는 이름만 내보내고 이메일 같은 계정 정보는 내보내지 않습니다.
export default class Review {
  id: number;
  bookId: number;
  userId: string;
  authorName: string;
  body: string;
  rating: number | null;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
  book?: { id: number; title: string; author: string; color: string; coverUrl: string };

  constructor(row: ReviewRow, authorName: string) {
    this.id = Number(row.id);
    this.bookId = Number(row.book_id);
    this.userId = row.user_id;
    this.authorName = authorName;
    this.body = row.body;
    this.rating = row.rating;
    this.likeCount = Number(row.like_count);
    this.createdAt = row.created_at;
    this.updatedAt = row.updated_at;
  }

  static fromDatabase(row: ReviewRow, authorName = "독자"): Review {
    return new Review(row, authorName);
  }
}
