import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

// .env의 Supabase 주소와 키로 모든 표에 연결되는지 확인합니다. (npm run db:check)
const TABLES = [
  ["profiles", "id"],
  ["books", "id"],
  ["shelf_items", "id"],
  ["reviews", "id"],
  ["review_likes", "review_id"],
  ["quotes", "id"],
  ["quote_likes", "quote_id"],
  ["shelf_follows", "id"],
  ["recommendations", "id"],
  ["spine_submissions", "id"],
] as const;

async function main() {
  for (const [table, column] of TABLES) {
    const { error } = await getSupabase().from(table).select(column).limit(1);
    if (error) throwDatabaseError(error);
    console.log(`[Supabase] ${table} 연결 확인 성공`);
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
