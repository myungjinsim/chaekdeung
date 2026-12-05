import type { BookRow, BookStatsRow } from "../types/database.types";

export type BookStats = { shelfCount: number; doneCount: number; reviewCount: number };

// DB의 책 행(snake_case)을 화면에 보내는 모양(camelCase)으로 바꿉니다.
export default class Book {
  id: number;
  goodsNo: number;
  title: string;
  author: string;
  publisher: string;
  publishedOn: string;
  pageCount: number | null;
  widthMm: number | null;
  heightMm: number | null;
  thicknessMm: number | null;
  coverUrl: string;
  spineUrl: string;
  hasSpine: boolean;
  spineWidthPx: number | null;
  spineHeightPx: number | null;
  color: string;
  // 책등 사진을 제보해 승인받은 회원의 닉네임(예스24 사진이면 null). 서비스가 채웁니다.
  spineCreditName: string | null = null;
  createdAt: string;
  shelfCount?: number;
  doneCount?: number;
  reviewCount?: number;

  constructor(row: BookRow) {
    this.id = Number(row.id);
    this.goodsNo = Number(row.yes24_goods_no);
    this.title = row.title;
    this.author = row.author;
    this.publisher = row.publisher;
    this.publishedOn = row.published_on;
    this.pageCount = row.page_count;
    this.widthMm = row.width_mm;
    this.heightMm = row.height_mm;
    this.thicknessMm = row.thickness_mm;
    this.coverUrl = row.cover_url;
    this.spineUrl = row.spine_url;
    this.hasSpine = row.has_spine;
    this.spineWidthPx = row.spine_width_px;
    this.spineHeightPx = row.spine_height_px;
    this.color = row.color;
    this.createdAt = row.created_at;
  }

  static fromDatabase(row: BookRow, stats?: BookStatsRow | null): Book {
    const book = new Book(row);
    return stats === undefined ? book : book.withStats(stats);
  }

  withStats(stats: BookStatsRow | null): this {
    this.shelfCount = Number(stats?.shelf_count ?? 0);
    this.doneCount = Number(stats?.done_count ?? 0);
    this.reviewCount = Number(stats?.review_count ?? 0);
    return this;
  }
}
