// 로컬 전용 이메일 로그인 대역.
// Supabase Auth(GoTrue)의 HTTP 약속 중 이 프로젝트가 쓰는 부분만 구현합니다:
//   가입, 이메일·비밀번호 로그인, 토큰 갱신, 내 정보, 로그아웃, 설정 조회, 관리자용 계정 생성.
// Google·네이버 로그인은 실제 Supabase 프로젝트에서만 동작합니다(여기서는 "사용 불가"로 응답).
import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const ACCESS_TOKEN_SECONDS = 3600;
const b64url = (value) => Buffer.from(value).toString("base64url");

export function signJwt(payload, secret) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const signature = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${signature}`;
}

export function verifyJwt(token, secret) {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) return null;
  const expected = createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest();
  const given = Buffer.from(parts[2], "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (typeof payload.exp === "number" && payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

async function checkPassword(password, stored) {
  const [kind, salt, hash] = String(stored ?? "").split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64url"), expected.length);
  return timingSafeEqual(actual, expected);
}

function userJson(row) {
  const provider = row.raw_app_meta_data?.provider ?? "email";
  return {
    id: row.id,
    aud: "authenticated",
    role: "authenticated",
    email: row.email,
    email_confirmed_at: row.created_at,
    confirmed_at: row.created_at,
    last_sign_in_at: row.last_sign_in_at,
    phone: "",
    app_metadata: { provider, providers: [provider] },
    user_metadata: row.raw_user_meta_data ?? {},
    identities: [],
    created_at: row.created_at,
    updated_at: row.updated_at,
    is_anonymous: false,
  };
}

const authError = (status, error_code, msg) => ({ status, body: { code: status, error_code, msg } });
const validEmail = (value) => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;

export function createAuth({ pool, jwtSecret, serviceKey }) {
  async function session(row) {
    const sessionId = randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const access_token = signJwt(
      {
        iss: "chaekdeung-local/auth/v1",
        sub: row.id,
        aud: "authenticated",
        role: "authenticated",
        email: row.email,
        iat: now,
        exp: now + ACCESS_TOKEN_SECONDS,
        session_id: sessionId,
        app_metadata: { provider: "email", providers: ["email"] },
        user_metadata: row.raw_user_meta_data ?? {},
      },
      jwtSecret,
    );
    const refresh_token = randomBytes(24).toString("base64url");
    await pool.query("insert into auth.refresh_tokens(token, user_id, session_id) values ($1, $2, $3)", [
      refresh_token,
      row.id,
      sessionId,
    ]);
    await pool.query("update auth.users set last_sign_in_at = now() where id = $1", [row.id]);
    return {
      access_token,
      token_type: "bearer",
      expires_in: ACCESS_TOKEN_SECONDS,
      expires_at: now + ACCESS_TOKEN_SECONDS,
      refresh_token,
      user: userJson(row),
    };
  }

  async function createUser({ email, password, data }) {
    if (!validEmail(email)) return authError(400, "validation_failed", "Unable to validate email address: invalid format");
    if (typeof password !== "string" || password.length < 6 || password.length > 72)
      return authError(422, "weak_password", "Password should be at least 6 characters.");
    const metadata = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    try {
      const { rows } = await pool.query(
        `insert into auth.users(email, encrypted_password, raw_user_meta_data, raw_app_meta_data)
         values ($1, $2, $3, '{"provider":"email","providers":["email"]}') returning *`,
        [email.trim().toLowerCase(), await hashPassword(password), JSON.stringify(metadata)],
      );
      return { row: rows[0] };
    } catch (error) {
      if (error.code === "23505") return authError(422, "user_already_exists", "User already registered");
      throw error;
    }
  }

  async function userFromRequest(req) {
    const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    const claims = verifyJwt(token, jwtSecret);
    if (!claims?.sub || claims.role !== "authenticated") return null;
    const { rows } = await pool.query("select * from auth.users where id = $1", [claims.sub]);
    return rows[0] ? { row: rows[0], claims } : null;
  }

  // 실제 Supabase Auth처럼 관리용 주소는 Authorization: Bearer <서버 키>가 있어야 합니다.
  // apikey 머리말만 보내면 401입니다(supabase-js는 둘 다 보냅니다).
  const isService = (req) => {
    const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    return verifyJwt(token, jwtSecret)?.role === "service_role";
  };

  // 반환값: { status, body } — body가 없으면 본문 없이 응답합니다.
  return async function handle(req, path, query, body) {
    const route = `${req.method} ${path}`;

    if (route === "GET /settings")
      return {
        status: 200,
        body: {
          external: { email: true, google: false, phone: false },
          disable_signup: false,
          mailer_autoconfirm: true,
          phone_autoconfirm: false,
        },
      };

    if (route === "POST /signup") {
      const created = await createUser(body ?? {});
      if (!created.row) return created;
      return { status: 200, body: await session(created.row) };
    }

    if (route === "POST /token" && query.get("grant_type") === "password") {
      const { rows } = await pool.query("select * from auth.users where email = $1", [
        String(body?.email ?? "").trim().toLowerCase(),
      ]);
      const ok = rows[0] && (await checkPassword(String(body?.password ?? ""), rows[0].encrypted_password));
      if (!ok) return authError(400, "invalid_credentials", "Invalid login credentials");
      return { status: 200, body: await session(rows[0]) };
    }

    if (route === "POST /token" && query.get("grant_type") === "refresh_token") {
      const { rows } = await pool.query(
        `update auth.refresh_tokens set revoked = true where token = $1 and not revoked returning user_id`,
        [String(body?.refresh_token ?? "")],
      );
      if (!rows[0]) return authError(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      const user = await pool.query("select * from auth.users where id = $1", [rows[0].user_id]);
      return { status: 200, body: await session(user.rows[0]) };
    }

    if (route === "GET /user") {
      const found = await userFromRequest(req);
      if (!found) return authError(403, "bad_jwt", "invalid JWT: unable to parse or verify signature");
      return { status: 200, body: userJson(found.row) };
    }

    if (route === "PUT /user") {
      const found = await userFromRequest(req);
      if (!found) return authError(403, "bad_jwt", "invalid JWT: unable to parse or verify signature");
      if (body?.password !== undefined) {
        if (typeof body.password !== "string" || body.password.length < 6)
          return authError(422, "weak_password", "Password should be at least 6 characters.");
        await pool.query("update auth.users set encrypted_password = $1, updated_at = now() where id = $2", [
          await hashPassword(body.password),
          found.row.id,
        ]);
      }
      return { status: 200, body: userJson(found.row) };
    }

    if (route === "POST /logout") {
      const found = await userFromRequest(req);
      if (found?.claims.session_id)
        await pool.query("update auth.refresh_tokens set revoked = true where session_id = $1", [
          found.claims.session_id,
        ]);
      return { status: 204 };
    }

    if (route === "GET /authorize")
      return authError(400, "validation_failed", "Unsupported provider: provider is not enabled");

    // 아래는 서버의 Secret key로만 부를 수 있는 관리자 API입니다.
    if (path.startsWith("/admin/")) {
      if (!req.headers.authorization) return authError(401, "no_authorization", "This endpoint requires a valid Bearer token");
      if (!isService(req)) return authError(403, "not_admin", "User not allowed");
      if (route === "GET /admin/custom-providers") return { status: 200, body: { providers: [] } };
      if (route === "POST /admin/users") {
        const created = await createUser({ ...body, data: body?.user_metadata });
        if (!created.row) return created;
        return { status: 200, body: userJson(created.row) };
      }
      const userId = path.match(/^\/admin\/users\/([0-9a-f-]{36})$/i)?.[1];
      if (userId && req.method === "DELETE") {
        await pool.query("delete from auth.users where id = $1", [userId]);
        return { status: 200, body: {} };
      }
    }

    return authError(404, "not_found", "이 로컬 로그인 대역이 지원하지 않는 요청입니다.");
  };
}
