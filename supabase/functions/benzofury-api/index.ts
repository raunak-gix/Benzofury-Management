import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const SESSION_COOKIE_NAME = "bf_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERATIONS = 100_000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/;
const VALID_PRIMARY_POS = new Set(["GK", "DEF", "MID", "FWD"]);
const VALID_FEET = new Set(["Right", "Left", "Both"]);
const VALID_SPECIFIC_ROLES = new Set([
  "GK", "CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB",
  "CDM", "CM", "LCM", "RCM", "CAM", "LAM", "RAM", "LM", "RM",
  "LW", "RW", "CF", "ST",
]);
const POS_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

function jsonResponse(
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

function makeSessionCookie(token: string, remember: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Path=/",
  ];
  if (remember) parts.push(`Max-Age=${SESSION_MAX_AGE}`);
  return parts.join("; ");
}

function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

function parseSessionToken(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const val = part.slice(idx + 1).trim();
      return val || null;
    }
  }
  return null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hashPassword(password: string, saltHex?: string): Promise<{ saltHex: string; hashHex: string }> {
  const saltBytes = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const usedSalt = saltHex ?? bytesToHex(saltBytes);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return { saltHex: usedSalt, hashHex: bytesToHex(new Uint8Array(derived)) };
}

async function rest<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: T | null; headers: Headers }> {
  const headers: Record<string, string> = {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
  const text = await res.text();
  let data: T | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      data = null;
    }
  }
  return { ok: res.ok, status: res.status, data, headers: res.headers };
}

interface UserRow {
  id: number;
  username: string;
  display_name: string;
  password_salt?: string;
  password_hash?: string;
  created_at: string;
}

interface BoardStateRow {
  id: number;
  payload_json: Record<string, unknown> | null;
  revision: number;
  updated_by_name: string | null;
  updated_at: string | null;
  last_action: string | null;
}

interface LogRow {
  id: number;
  revision: number;
  username: string;
  action: string;
  created_at: string;
}

interface PlayerRow {
  id: string;
  short_name: string;
  full_name: string;
  primary_pos: string;
  specific_role: string;
  secondary_pos: string;
  jersey_number: number | null;
  preferred_foot: string;
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  stamina: number;
  notes: string;
  updated_by: string | null;
  updated_at: string | null;
}

function serializeUser(row: UserRow) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    createdAt: row.created_at,
  };
}

function serializeMeta(row: BoardStateRow | null) {
  return {
    revision: Number(row?.revision ?? 0),
    updatedBy: row?.updated_by_name ?? null,
    updatedAt: row?.updated_at ?? null,
    lastAction: row?.last_action ?? null,
  };
}

function serializeLogEntry(row: LogRow) {
  return {
    id: Number(row.id),
    revision: Number(row.revision),
    username: row.username,
    action: row.action,
    createdAt: row.created_at,
  };
}

function serializePlayer(row: PlayerRow) {
  return {
    id: row.id,
    name: row.short_name,
    fullName: row.full_name,
    pos: row.primary_pos,
    specificRole: row.specific_role,
    secondaryPos: row.secondary_pos,
    jerseyNumber: row.jersey_number,
    preferredFoot: row.preferred_foot,
    pace: Number(row.pace),
    shooting: Number(row.shooting),
    passing: Number(row.passing),
    dribbling: Number(row.dribbling),
    defending: Number(row.defending),
    stamina: Number(row.stamina),
    notes: row.notes,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

function clampStat(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(99, Math.round(n)));
}

async function cleanExpiredSessions(): Promise<void> {
  const nowIso = encodeURIComponent(new Date().toISOString());
  await rest(`sessions?expires_at=lte.${nowIso}`, { method: "DELETE" });
}

async function createSession(userId: number, remember: boolean): Promise<string> {
  await cleanExpiredSessions();
  const token = generateToken();
  const ms = remember ? SESSION_MAX_AGE * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ms).toISOString();
  await rest("sessions", {
    method: "POST",
    body: JSON.stringify({ token, user_id: userId, remember, expires_at: expiresAt }),
  });
  return token;
}

async function getAuthenticatedUser(req: Request): Promise<UserRow | null> {
  const token = parseSessionToken(req);
  if (!token) return null;
  const encodedToken = encodeURIComponent(token);
  const nowIso = encodeURIComponent(new Date().toISOString());
  const sessRes = await rest<Array<{ user_id: number }>>(
    `sessions?select=user_id&token=eq.${encodedToken}&expires_at=gt.${nowIso}&limit=1`,
  );
  if (!sessRes.ok || !sessRes.data || sessRes.data.length === 0) return null;
  const userId = sessRes.data[0].user_id;
  const userRes = await rest<UserRow[]>(
    `users?select=id,username,display_name,created_at&id=eq.${userId}&limit=1`,
  );
  if (!userRes.ok || !userRes.data || userRes.data.length === 0) return null;
  return userRes.data[0];
}

async function getBoardMeta(): Promise<BoardStateRow | null> {
  const res = await rest<BoardStateRow[]>(
    "board_state?select=id,revision,updated_by_name,updated_at,last_action&id=eq.1&limit=1",
  );
  return res.ok && res.data && res.data[0] ? res.data[0] : null;
}

async function appendEditLog(revision: number, user: UserRow, action: string, createdAt: string): Promise<void> {
  await rest("edit_log", {
    method: "POST",
    body: JSON.stringify({
      revision,
      user_id: user.id,
      username: user.display_name,
      action: action.slice(0, 160),
      created_at: createdAt,
    }),
  });
  // Keep latest 100 entries.
  const oldRes = await rest<Array<{ id: number }>>(
    "edit_log?select=id&order=id.desc&offset=100&limit=50",
  );
  if (oldRes.ok && oldRes.data && oldRes.data.length > 0) {
    const ids = oldRes.data.map((r) => r.id).join(",");
    await rest(`edit_log?id=in.(${ids})`, { method: "DELETE" });
  }
}

async function readJsonBody(req: Request): Promise<{ data?: Record<string, unknown>; error?: Response }> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { error: jsonResponse(415, { error: "Content-Type must be application/json." }) };
  }
  const raw = await req.text();
  if (!raw || raw.length > MAX_BODY_BYTES) {
    return { error: jsonResponse(400, { error: "Request body size is invalid." }) };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { error: jsonResponse(400, { error: "JSON payload must be an object." }) };
    }
    return { data: parsed as Record<string, unknown> };
  } catch {
    return { error: jsonResponse(400, { error: "Invalid JSON payload." }) };
  }
}

function normalizeRoute(pathname: string): string {
  // Works whether called via /functions/v1/benzofury-api/..., /benzofury-api/..., or /api/...
  const prefixes = ["/functions/v1/benzofury-api", "/benzofury-api", "/api"];
  for (const prefix of prefixes) {
    if (pathname === prefix) return "/";
    if (pathname.startsWith(prefix + "/")) return pathname.slice(prefix.length);
  }
  return pathname;
}

Deno.serve(async (req: Request) => {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return jsonResponse(500, { error: "Server database configuration missing." });
  }

  const url = new URL(req.url);
  const route = normalizeRoute(url.pathname);
  const method = req.method.toUpperCase();

  try {
    // GET /auth/status
    if (method === "GET" && route === "/auth/status") {
      const countRes = await rest<Array<{ id: number }>>("users?select=id", {
        headers: { Prefer: "count=exact", Range: "0-0" },
      });
      const contentRange = countRes.headers.get("content-range") ?? "";
      const totalMatch = contentRange.match(/\/(\d+)$/);
      const userCount = totalMatch ? parseInt(totalMatch[1], 10) : (countRes.data?.length ?? 0);
      const user = await getAuthenticatedUser(req);
      const metaRow = user ? await getBoardMeta() : null;
      return jsonResponse(200, {
        hasUsers: userCount > 0,
        userCount,
        user: user ? serializeUser(user) : null,
        meta: user && metaRow ? serializeMeta(metaRow) : null,
      });
    }

    // POST /auth/register
    if (method === "POST" && route === "/auth/register") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const displayName = String(data.username ?? "").trim();
      const password = String(data.password ?? "");
      const remember = data.remember !== false;

      if (!USERNAME_RE.test(displayName)) {
        return jsonResponse(400, {
          error: "Username must be 2-24 characters (letters, numbers, spaces, . _ -).",
        });
      }
      if (password.length < 4) {
        return jsonResponse(400, { error: "Password must be at least 4 characters long." });
      }

      const existing = await rest<Array<{ id: number }>>(
        `users?select=id&username=ilike.${encodeURIComponent(displayName)}&limit=1`,
      );
      if (existing.ok && existing.data && existing.data.length > 0) {
        return jsonResponse(409, {
          error: "That username is already registered. Please sign in instead.",
        });
      }

      const { saltHex, hashHex } = await hashPassword(password);
      const insertRes = await rest<UserRow[]>("users", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          username: displayName,
          display_name: displayName,
          password_salt: saltHex,
          password_hash: hashHex,
        }),
      });
      if (!insertRes.ok || !insertRes.data || !insertRes.data[0]) {
        if (insertRes.status === 409) {
          return jsonResponse(409, {
            error: "That username is already registered. Please sign in instead.",
          });
        }
        return jsonResponse(500, { error: "Could not register account." });
      }
      const user = insertRes.data[0];
      const token = await createSession(user.id, remember);
      return jsonResponse(
        201,
        { user: serializeUser(user), hasUsers: true },
        { "Set-Cookie": makeSessionCookie(token, remember) },
      );
    }

    // POST /auth/login
    if (method === "POST" && route === "/auth/login") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const username = String(data.username ?? "").trim();
      const password = String(data.password ?? "");
      const remember = data.remember !== false;

      if (!username || !password) {
        return jsonResponse(400, { error: "Enter both username and password." });
      }

      const userRes = await rest<UserRow[]>(
        `users?select=id,username,display_name,password_salt,password_hash,created_at&username=ilike.${encodeURIComponent(username)}&limit=1`,
      );
      const row = userRes.ok && userRes.data && userRes.data[0] ? userRes.data[0] : null;
      if (!row || !row.password_salt || !row.password_hash) {
        return jsonResponse(401, { error: "Invalid username or password." });
      }
      const { hashHex } = await hashPassword(password, row.password_salt);
      if (!timingSafeEqualHex(hashHex, row.password_hash)) {
        return jsonResponse(401, { error: "Invalid username or password." });
      }

      const token = await createSession(row.id, remember);
      return jsonResponse(
        200,
        { user: serializeUser(row) },
        { "Set-Cookie": makeSessionCookie(token, remember) },
      );
    }

    // POST /auth/logout
    if (method === "POST" && route === "/auth/logout") {
      const token = parseSessionToken(req);
      if (token) {
        await rest(`sessions?token=eq.${encodeURIComponent(token)}`, { method: "DELETE" });
      }
      return jsonResponse(200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
    }

    // Authenticated routes below
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return jsonResponse(401, { error: "Authentication required." });
    }

    // GET /state
    if (method === "GET" && route === "/state") {
      const res = await rest<BoardStateRow[]>(
        "board_state?select=id,payload_json,revision,updated_by_name,updated_at,last_action&id=eq.1&limit=1",
      );
      const row = res.ok && res.data && res.data[0] ? res.data[0] : null;
      return jsonResponse(200, {
        state: row?.payload_json ?? null,
        meta: serializeMeta(row),
      });
    }

    // GET /state/meta
    if (method === "GET" && route === "/state/meta") {
      const row = await getBoardMeta();
      return jsonResponse(200, { meta: serializeMeta(row) });
    }

    // PUT /state
    if (method === "PUT" && route === "/state") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const boardState = data.state;
      if (!boardState || typeof boardState !== "object" || Array.isArray(boardState)) {
        return jsonResponse(400, { error: "State must be a JSON object." });
      }
      const actionRaw = typeof data.action === "string" ? data.action.trim().slice(0, 160) : "";
      const action = actionRaw || "Updated tactical board";
      const nowIso = new Date().toISOString();

      const current = await getBoardMeta();
      const nextRev = Number(current?.revision ?? 0) + 1;
      const updRes = await rest<BoardStateRow[]>("board_state?id=eq.1", {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          payload_json: boardState,
          revision: nextRev,
          updated_by_user_id: user.id,
          updated_by_name: user.display_name,
          updated_at: nowIso,
          last_action: action,
        }),
      });
      const updated = updRes.ok && updRes.data && updRes.data[0] ? updRes.data[0] : null;
      if (!updated) {
        return jsonResponse(500, { error: "Could not save board state." });
      }
      await appendEditLog(Number(updated.revision), user, action, nowIso);
      return jsonResponse(200, { meta: serializeMeta(updated) });
    }

    // GET /log
    if (method === "GET" && route === "/log") {
      const res = await rest<LogRow[]>(
        "edit_log?select=id,revision,username,action,created_at&order=id.desc&limit=60",
      );
      return jsonResponse(200, {
        entries: res.ok && res.data ? res.data.map(serializeLogEntry) : [],
      });
    }

    // GET /players
    if (method === "GET" && route === "/players") {
      const res = await rest<PlayerRow[]>("players?select=*");
      const list = (res.ok && res.data ? res.data : []).sort(
        (a, b) =>
          (POS_ORDER[a.primary_pos] ?? 4) - (POS_ORDER[b.primary_pos] ?? 4) ||
          a.full_name.localeCompare(b.full_name),
      );
      return jsonResponse(200, { players: list.map(serializePlayer) });
    }

    // PUT /players/:id
    if (method === "PUT" && route.startsWith("/players/")) {
      const playerId = decodeURIComponent(route.slice("/players/".length)).trim();
      if (!playerId || playerId.includes("/") || playerId.length > 40) {
        return jsonResponse(400, { error: "Invalid player ID." });
      }
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;

      const existingRes = await rest<PlayerRow[]>(
        `players?select=*&id=eq.${encodeURIComponent(playerId)}&limit=1`,
      );
      const existing = existingRes.ok && existingRes.data && existingRes.data[0] ? existingRes.data[0] : null;
      if (!existing) {
        return jsonResponse(404, { error: "Player not found." });
      }

      const shortName = String(data.name ?? existing.short_name).trim().slice(0, 20) || existing.short_name;
      const fullName = String(data.fullName ?? existing.full_name).trim().slice(0, 48) || existing.full_name;
      const primaryPos = String(data.pos ?? existing.primary_pos).toUpperCase().trim();
      if (!VALID_PRIMARY_POS.has(primaryPos)) {
        return jsonResponse(400, { error: "Primary position must be GK, DEF, MID, or FWD." });
      }
      const specificRole = String(data.specificRole ?? existing.specific_role).toUpperCase().trim();
      if (specificRole && !VALID_SPECIFIC_ROLES.has(specificRole)) {
        return jsonResponse(400, { error: "Invalid specific role." });
      }
      const secondaryPos = String(data.secondaryPos ?? existing.secondary_pos).trim().slice(0, 40);
      const preferredFootRaw = String(data.preferredFoot ?? existing.preferred_foot).trim();
      const preferredFoot = VALID_FEET.has(preferredFootRaw) ? preferredFootRaw : "Right";

      let jerseyNumber: number | null = null;
      const rawNum = data.jerseyNumber;
      if (rawNum !== undefined && rawNum !== null && rawNum !== "") {
        const parsedNum = Number(rawNum);
        if (Number.isInteger(parsedNum) && parsedNum >= 1 && parsedNum <= 99) {
          jerseyNumber = parsedNum;
        }
      }

      const nowIso = new Date().toISOString();
      const updRes = await rest<PlayerRow[]>(`players?id=eq.${encodeURIComponent(playerId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          short_name: shortName,
          full_name: fullName,
          primary_pos: primaryPos,
          specific_role: specificRole,
          secondary_pos: secondaryPos,
          jersey_number: jerseyNumber,
          preferred_foot: preferredFoot,
          pace: clampStat(data.pace, existing.pace),
          shooting: clampStat(data.shooting, existing.shooting),
          passing: clampStat(data.passing, existing.passing),
          dribbling: clampStat(data.dribbling, existing.dribbling),
          defending: clampStat(data.defending, existing.defending),
          stamina: clampStat(data.stamina, existing.stamina),
          notes: String(data.notes ?? existing.notes).trim().slice(0, 400),
          updated_by: user.display_name,
          updated_at: nowIso,
        }),
      });
      const updated = updRes.ok && updRes.data && updRes.data[0] ? updRes.data[0] : null;
      if (!updated) {
        return jsonResponse(500, { error: "Could not update player profile." });
      }
      const metaRow = await getBoardMeta();
      await appendEditLog(
        Number(metaRow?.revision ?? 0),
        user,
        `Updated profile: ${fullName} (${primaryPos} · ${specificRole || primaryPos})`,
        nowIso,
      );
      return jsonResponse(200, { player: serializePlayer(updated) });
    }

    return jsonResponse(404, { error: "Not found." });
  } catch (err) {
    console.error("benzofury-api error:", err);
    return jsonResponse(500, { error: "Internal server error." });
  }
});
