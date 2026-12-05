// supabase/schema.sql의 표와 함수를 TypeScript 형으로 옮긴 것입니다.
export type ProfileRow = {
  id: string;
  email: string;
  name: string;
  avatar: string;
  provider: string;
  user_type: "user" | "admin";
  is_active: boolean;
  shelf_visibility: "public" | "code";
  created_at: string;
  updated_at: string;
};
export type ShelfCodeRow = {
  user_id: string;
  code: string;
  created_at: string;
};
export type BookRow = {
  id: number;
  yes24_goods_no: number;
  title: string;
  author: string;
  publisher: string;
  published_on: string;
  page_count: number | null;
  width_mm: number | null;
  height_mm: number | null;
  thickness_mm: number | null;
  cover_url: string;
  spine_url: string;
  has_spine: boolean;
  spine_width_px: number | null;
  spine_height_px: number | null;
  spine_submitted_by: string | null;
  color: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
export type BookInsert = Pick<BookRow, "title" | "yes24_goods_no"> &
  Partial<Omit<BookRow, "id" | "title" | "yes24_goods_no" | "created_at" | "updated_at">>;
export type ShelfStatus = "to_read" | "reading" | "done";
export type ShelfItemRow = {
  id: number;
  user_id: string;
  book_id: number;
  status: ShelfStatus;
  added_at: string;
  finished_at: string | null;
  recommendation_id: number | null;
  found_from: string | null;
  found_from_name: string;
  updated_at: string;
};
export type ShelfItemInsert = Pick<ShelfItemRow, "user_id" | "book_id"> &
  Partial<Pick<ShelfItemRow, "status" | "found_from" | "found_from_name">>;
export type ReviewRow = {
  id: number;
  user_id: string;
  book_id: number;
  body: string;
  rating: number | null;
  like_count: number;
  created_at: string;
  updated_at: string;
};
export type ReviewInsert = Pick<ReviewRow, "user_id" | "book_id" | "body"> &
  Partial<Pick<ReviewRow, "rating">>;
export type ReviewLikeRow = {
  review_id: number;
  user_id: string;
  created_at: string;
};
export type ShelfFollowRow = {
  id: number;
  follower_id: string;
  owner_id: string;
  created_at: string;
};
export type RecommendationRow = {
  id: number;
  owner_id: string;
  recommender_id: string;
  book_id: number;
  memo: string;
  status: "pending" | "shelved" | "returned";
  created_at: string;
  decided_at: string | null;
  updated_at: string;
};
export type SpineSubmissionRow = {
  id: number;
  book_id: number;
  submitter_id: string;
  image_path: string;
  width_px: number;
  height_px: number;
  status: "pending" | "approved" | "rejected";
  reject_reason: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};
export type BookStatsRow = {
  book_id: number;
  shelf_count: number;
  done_count: number;
  review_count: number;
};
type ReviewJson = Pick<ReviewRow, "id" | "body" | "rating" | "like_count" | "created_at" | "updated_at">;
// chaekdeung_shelf_by_code 함수가 돌려주는 JSON 모양
export type SharedShelfJson = {
  owner_id: string;
  owner_name: string;
  visibility: "public" | "code";
  follower_count: number;
  viewer_follow_id: number | null;
  items: {
    id: number;
    status: ShelfStatus;
    added_at: string;
    finished_at: string | null;
    book: BookRow;
    review: ReviewJson | null;
    recommended_by_name: string | null;
  }[];
  recommendations: {
    id: number;
    created_at: string;
    book: BookRow;
    recommender_name: string;
    mine: boolean;
    memo: string | null;
  }[];
};
// chaekdeung_followed_shelves 함수가 돌려주는 JSON 모양(팔로우한 책장마다 한 줄)
export type FollowedShelfJson = {
  follow_id: number;
  followed_at: string;
  owner_name: string;
  visible: boolean;
  code: string | null;
  items: { id: number; status: ShelfStatus; book: BookRow }[];
};
type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};
export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow, ProfileRow>;
      shelf_codes: Table<ShelfCodeRow, ShelfCodeRow>;
      books: Table<BookRow, BookInsert>;
      shelf_items: Table<ShelfItemRow, ShelfItemInsert, Partial<Pick<ShelfItemRow, "status">>>;
      reviews: Table<ReviewRow, ReviewInsert, Partial<Pick<ReviewRow, "body" | "rating">>>;
      review_likes: Table<ReviewLikeRow, Pick<ReviewLikeRow, "review_id" | "user_id">>;
      shelf_follows: Table<ShelfFollowRow, Pick<ShelfFollowRow, "follower_id" | "owner_id">>;
      recommendations: Table<RecommendationRow, RecommendationRow, Partial<Pick<RecommendationRow, "memo">>>;
      spine_submissions: Table<
        SpineSubmissionRow,
        Pick<SpineSubmissionRow, "book_id" | "submitter_id" | "image_path" | "width_px" | "height_px">,
        Partial<SpineSubmissionRow>
      >;
    };
    Views: Record<never, never>;
    Functions: {
      set_chaekdeung_user_type: {
        Args: { p_user_id: string; p_user_type: string };
        Returns: ProfileRow[];
      };
      set_chaekdeung_user_active: {
        Args: { p_user_id: string; p_active: boolean };
        Returns: ProfileRow[];
      };
      deactivate_chaekdeung_account: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      set_chaekdeung_shelf_visibility: {
        Args: { p_user_id: string; p_visibility: string };
        Returns: string;
      };
      chaekdeung_assign_shelf_code: {
        Args: { p_user_id: string };
        Returns: string;
      };
      chaekdeung_shelf_by_code: {
        Args: { p_code: string; p_viewer_id: string | null };
        Returns: SharedShelfJson | null;
      };
      chaekdeung_random_shelf_code: {
        Args: { p_exclude_user_id: string | null; p_exclude_code: string | null; p_min_books: number };
        Returns: string | null;
      };
      chaekdeung_followed_shelves: {
        Args: { p_follower_id: string };
        Returns: FollowedShelfJson[];
      };
      chaekdeung_popular_books: {
        Args: { p_limit: number };
        Returns: BookStatsRow[];
      };
      chaekdeung_book_stats: {
        Args: { p_book_ids: number[] };
        Returns: BookStatsRow[];
      };
      create_recommendation: {
        Args: { p_owner_id: string; p_recommender_id: string; p_book_id: number; p_memo: string };
        Returns: RecommendationRow[];
      };
      decide_recommendation: {
        Args: { p_recommendation_id: number; p_owner_id: string; p_action: string };
        Returns: RecommendationRow[];
      };
      approve_spine_submission: {
        Args: { p_submission_id: number; p_reviewer_id: string; p_spine_url: string };
        Returns: BookRow[];
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}
