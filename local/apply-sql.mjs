// SQL 파일을 PostgreSQL에 그대로 실행합니다. Supabase SQL Editor에 붙여 넣는 대신 쓸 수 있습니다.
// 사용법: DATABASE_URL="postgresql://postgres.<ref>:<DB 비밀번호>@<호스트>:5432/postgres" \
//         node apply-sql.mjs ../supabase/schema.sql ../supabase/seed.sql ../supabase/rls-verify.sql
// (연결 문자열은 Supabase 화면의 Connect → Session pooler에 있습니다. 비밀번호가 들어 있으니 파일에 적어 두지 않습니다.)
import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL;
const files = process.argv.slice(2);
if (!url || !files.length) {
  console.error('DATABASE_URL과 실행할 SQL 파일을 주세요. 예: DATABASE_URL="postgresql://…" node apply-sql.mjs ../supabase/schema.sql');
  process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  for (const file of files) {
    const result = await client.query(readFileSync(file, "utf8"));
    const last = Array.isArray(result) ? result.at(-1) : result;
    // rls-verify.sql처럼 마지막에 pass 열이 있는 표를 돌려주면 통과 여부를 셉니다.
    if (last?.fields?.some((field) => field.name === "pass")) {
      const failed = last.rows.filter((row) => !row.pass);
      console.log(`${path.basename(file)}: ${last.rows.length}항목 중 ${last.rows.length - failed.length}항목 통과`);
      for (const row of failed) console.log(`  실패: ${row.actor} / ${row.action} → ${row.actual}`);
      if (failed.length) process.exitCode = 1;
    } else console.log(`${path.basename(file)}: 실행함`);
  }
} catch (error) {
  console.error(`실행하지 못했습니다: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
