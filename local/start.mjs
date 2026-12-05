// Docker 없이 로컬에서 Supabase 자리를 대신하는 개발용 묶음입니다.
//   - 진짜 PostgreSQL (embedded-postgres가 내려받은 실행 파일)
//   - 진짜 PostgREST (Supabase의 Data API와 같은 프로그램, 처음 한 번 내려받음)
//   - 이메일 로그인 대역 (auth.mjs)
// 세 가지를 Supabase와 같은 주소 모양(/auth/v1, /rest/v1)으로 한 포트에 묶습니다.
// 사용법: npm start (데이터 유지) / npm run reset (데이터를 지우고 새로 시작)
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAuth, signJwt } from "./auth.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const dataDir = path.join(here, ".data");
const binDir = path.join(here, ".bin");
const pgDir = path.join(dataDir, "pg");
const keysFile = path.join(dataDir, "keys.json");
const GATEWAY_PORT = Number(process.env.LOCAL_SUPABASE_PORT ?? 54321);
const PG_PORT = Number(process.env.LOCAL_PG_PORT ?? 54322);
const REST_PORT = Number(process.env.LOCAL_REST_PORT ?? 54323);
const POSTGREST_VERSION = "v16.7";

// --reset은 DB 데이터만 지웁니다. 키(keys.json)는 그대로 두어 server/.env 등을 다시 만들 필요가 없습니다.
if (process.argv.includes("--reset")) rmSync(pgDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

// 로컬 전용 키. 처음 실행할 때 무작위로 만들어 .data(커밋 제외)에 둡니다.
function loadKeys() {
  if (existsSync(keysFile)) return JSON.parse(readFileSync(keysFile, "utf8"));
  const jwtSecret = randomBytes(48).toString("base64url");
  const claims = { iss: "chaekdeung-local", iat: Math.floor(Date.now() / 1000), exp: 4102444800 };
  const keys = {
    jwtSecret,
    dbPassword: randomBytes(18).toString("base64url"),
    authenticatorPassword: randomBytes(18).toString("base64url"),
    anonKey: signJwt({ ...claims, role: "anon" }, jwtSecret),
    serviceKey: signJwt({ ...claims, role: "service_role" }, jwtSecret),
  };
  writeFileSync(keysFile, JSON.stringify(keys, null, 2), { mode: 0o600 });
  return keys;
}
const keys = loadKeys();

function ensurePostgrest() {
  const binary = path.join(binDir, "postgrest");
  if (existsSync(binary)) return binary;
  const arch = process.arch === "arm64" ? "aarch64" : "x86-64";
  const platform = process.platform === "darwin" ? "macos" : "linux-static";
  const name = `postgrest-${POSTGREST_VERSION}-${platform}-${arch}.tar.xz`;
  const url = `https://github.com/PostgREST/postgrest/releases/download/${POSTGREST_VERSION}/${name}`;
  console.log(`[local] PostgREST ${POSTGREST_VERSION}을 내려받습니다: ${url}`);
  mkdirSync(binDir, { recursive: true });
  const archive = path.join(binDir, name);
  execFileSync("curl", ["-fsSL", "-o", archive, url], { stdio: "inherit" });
  execFileSync("tar", ["-xJf", archive, "-C", binDir], { stdio: "inherit" });
  rmSync(archive);
  return binary;
}

let stopping = false;
const database = new EmbeddedPostgres({
  databaseDir: pgDir,
  user: "postgres",
  password: keys.dbPassword,
  port: PG_PORT,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: (message) => {
    const text = String(message?.message ?? message);
    if (!stopping && /FATAL|PANIC/.test(text)) console.error("[postgres]", text.trim());
  },
});

let postgrest;
let gateway;
let admin;
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  gateway?.close();
  postgrest?.kill("SIGTERM");
  await admin?.end().catch(() => {});
  await database.stop().catch(() => {});
  process.exit(code);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

async function main() {
  const postgrestBinary = ensurePostgrest();
  const fresh = !existsSync(path.join(pgDir, "PG_VERSION"));
  if (fresh) await database.initialise();
  await database.start();

  admin = new pg.Pool({
    host: "127.0.0.1",
    port: PG_PORT,
    user: "postgres",
    password: keys.dbPassword,
    database: "postgres",
    max: 4,
  });
  admin.on("error", () => {});
  await admin.query(readFileSync(path.join(here, "bootstrap.sql"), "utf8"));
  await admin.query(`alter role authenticator with password '${keys.authenticatorPassword}'`);
  // 스키마와 시드는 여러 번 실행해도 안전하게 쓰여 있어, 시작할 때마다 최신 내용을 반영합니다.
  for (const file of ["schema.sql", "seed.sql"]) {
    const sqlPath = path.join(root, "supabase", file);
    if (existsSync(sqlPath)) await admin.query(readFileSync(sqlPath, "utf8"));
  }
  console.log(`[local] PostgreSQL 준비 완료 (포트 ${PG_PORT}${fresh ? ", 새 데이터베이스" : ""})`);

  // macOS용 PostgREST는 libpq를 따로 찾습니다. embedded-postgres에 들어 있는 것을 쓰게 합니다.
  const libDir = path.join(here, "node_modules", "@embedded-postgres", `${process.platform}-${process.arch}`, "native", "lib");
  postgrest = spawn(postgrestBinary, [], {
    env: {
      ...process.env,
      DYLD_FALLBACK_LIBRARY_PATH: [libDir, process.env.DYLD_FALLBACK_LIBRARY_PATH].filter(Boolean).join(":"),
      LD_LIBRARY_PATH: [libDir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":"),
      PGRST_DB_URI: `postgres://authenticator:${keys.authenticatorPassword}@127.0.0.1:${PG_PORT}/postgres`,
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: keys.jwtSecret,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(REST_PORT),
      PGRST_DB_CHANNEL_ENABLED: "true",
      PGRST_LOG_LEVEL: "error",
    },
    stdio: ["ignore", "inherit", "inherit"],
  });
  postgrest.on("exit", (code) => {
    if (!stopping) {
      console.error(`[local] PostgREST가 종료되었습니다 (코드 ${code}).`);
      void shutdown(1);
    }
  });
  await waitFor(`http://127.0.0.1:${REST_PORT}/`);

  const handleAuth = createAuth({ pool: admin, jwtSecret: keys.jwtSecret, serviceKey: keys.serviceKey });
  gateway = http.createServer((req, res) => {
    route(req, res, handleAuth).catch((error) => {
      console.error("[local]", error);
      if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: 500, msg: "local supabase error" }));
    });
  });
  await new Promise((resolve) => gateway.listen(GATEWAY_PORT, "127.0.0.1", resolve));

  const supabaseUrl = `http://127.0.0.1:${GATEWAY_PORT}`;
  syncEnv(path.join(root, "server", ".env"), {
    PORT: "3000",
    NODE_ENV: "development",
    SUPABASE_URL: supabaseUrl,
    SUPABASE_SECRET_KEY: keys.serviceKey,
    SUPABASE_PUBLISHABLE_KEY: keys.anonKey,
    CLIENT_URL: "http://localhost:5173,http://127.0.0.1:5173",
    // 로컬에는 Supabase Storage가 없어 책등 사진을 server/.uploads 폴더에 저장합니다.
    STORAGE_DRIVER: "local",
    PUBLIC_API_URL: "http://localhost:3000",
  });
  syncEnv(path.join(root, "client", ".env.local"), {
    VITE_API_BASE_URL: "http://localhost:3000",
    VITE_SUPABASE_URL: supabaseUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: keys.anonKey,
  });
  console.log(`[local] Supabase 대역이 ${supabaseUrl} 에서 실행 중입니다. (끝내려면 Ctrl+C)`);
  console.log("[local]   /auth/v1 = 이메일 로그인 대역,  /rest/v1 = PostgREST");
}

// 로컬 전용 설정 파일(커밋 제외)을 만들거나, 이 스크립트가 만든 파일이면 로컬 주소·키만 최신으로 맞춥니다.
// 직접 만든 파일(예: 실제 Supabase 프로젝트 값을 넣은 .env)은 건드리지 않습니다.
const ENV_MARK = "# node local/start.mjs가 만든 로컬 전용 설정입니다. 커밋되지 않습니다.";
function syncEnv(file, values) {
  if (!existsSync(path.dirname(file))) return;
  const existing = existsSync(file) ? readFileSync(file, "utf8") : null;
  if (existing !== null && !/^# .*로컬 전용 설정입니다/.test(existing)) {
    console.log(`[local] ${path.relative(root, file)} 은(는) 직접 만든 파일이라 그대로 둡니다.`);
    return;
  }
  const lines = (existing ?? ENV_MARK + "\n").split("\n");
  for (const [name, value] of Object.entries(values)) {
    const index = lines.findIndex((line) => line.startsWith(`${name}=`));
    if (index >= 0) lines[index] = `${name}=${value}`;
    else lines.splice(lines.at(-1) === "" ? lines.length - 1 : lines.length, 0, `${name}=${value}`);
  }
  const next = lines.join("\n").replace(/\n*$/, "\n");
  if (next !== existing) {
    writeFileSync(file, next, { mode: 0o600 });
    console.log(`[local] ${path.relative(root, file)} 파일을 ${existing === null ? "만들었습니다" : "최신 값으로 맞췄습니다"}.`);
  }
}

async function waitFor(url) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(500) });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  throw new Error(`${url} 이(가) 응답하지 않습니다.`);
}

function cors(req) {
  return {
    "Access-Control-Allow-Origin": req.headers.origin ?? "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD",
    "Access-Control-Allow-Headers":
      req.headers["access-control-request-headers"] ?? "authorization,apikey,content-type,x-client-info",
    "Access-Control-Expose-Headers": "content-range,x-supabase-api-version",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error("request body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function route(req, res, handleAuth) {
  const url = new URL(req.url, "http://local");
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors(req));
    return res.end();
  }
  // Supabase 게이트웨이처럼 apikey가 없는 요청은 받지 않습니다.
  const apikey = req.headers.apikey ?? url.searchParams.get("apikey");
  if (apikey !== keys.anonKey && apikey !== keys.serviceKey) {
    res.writeHead(401, { ...cors(req), "Content-Type": "application/json" });
    return res.end(JSON.stringify({ message: "No API key found in request" }));
  }

  if (url.pathname.startsWith("/auth/v1/")) {
    const raw = await readBody(req);
    let body;
    try {
      body = raw.length ? JSON.parse(raw.toString("utf8")) : undefined;
    } catch {
      body = undefined;
    }
    const result = await handleAuth(req, url.pathname.slice("/auth/v1".length), url.searchParams, body);
    res.writeHead(result.status, {
      ...cors(req),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    return res.end(result.body === undefined ? undefined : JSON.stringify(result.body));
  }

  if (url.pathname.startsWith("/rest/v1")) {
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : await readBody(req);
    const headers = { ...req.headers };
    for (const name of ["host", "connection", "content-length", "apikey", "origin"]) delete headers[name];
    if (!headers.authorization) headers.authorization = `Bearer ${apikey}`;
    const target = `http://127.0.0.1:${REST_PORT}${url.pathname.slice("/rest/v1".length) || "/"}${url.search}`;
    const upstream = await fetch(target, { method: req.method, headers, body });
    const responseHeaders = { ...cors(req) };
    for (const [name, value] of upstream.headers) {
      if (!["transfer-encoding", "connection", "content-encoding", "content-length"].includes(name))
        responseHeaders[name] = value;
    }
    res.writeHead(upstream.status, responseHeaders);
    return res.end(Buffer.from(await upstream.arrayBuffer()));
  }

  res.writeHead(404, { ...cors(req), "Content-Type": "application/json" });
  res.end(JSON.stringify({ message: "not found" }));
}

main().catch(async (error) => {
  console.error("[local] 시작하지 못했습니다:", error);
  await shutdown(1);
});
