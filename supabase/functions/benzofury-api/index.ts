import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const GEMINI_API_KEY = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
const GEMINI_MODEL = (Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite").trim() || "gemini-3.5-flash-lite";

const SESSION_COOKIE_NAME = "bf_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERATIONS = 100_000;
const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB (multiple compressed photos)

const GOOGLE_SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1fI7XU-HJFhWLc6kZuFqGDuLxE0Wu_mXP_yKYgQMOpu8/export?format=csv";

const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/;
const PRACTICE_PHOTO_NAME_RE = /^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/;
const PRACTICE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/is;
const MAX_PRACTICE_PHOTOS = 20;
const MAX_PRACTICE_PHOTO_BYTES = 6 * 1024 * 1024;
const VALID_ARCHIVE_SEASONS = new Set(["2025", "2026"]);
const VALID_PRIMARY_POS = new Set(["GK", "DEF", "MID", "FWD"]);
const VALID_FEET = new Set(["Right", "Left", "Both"]);
const VALID_AVAILABILITY = new Set(["FIT", "INJURED", "DOUBTFUL"]);
const VALID_SPECIFIC_ROLES = new Set([
  "GK", "CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB",
  "CDM", "CM", "LCM", "RCM", "CAM", "LAM", "RAM", "LM", "RM",
  "LW", "RW", "CF", "ST",
]);
const POS_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
const SHEET_NAME_ALIASES: Record<string, string> = {
  "sujay das": "sujoy",
  "sujoy das": "sujoy",
  "md ashik akhtaar": "ashik",
  "md ashik akhtar": "ashik",
  "asifur rahaman": "sub-6",
  "gaurav bhujal": "sub-1",
  "kumarjeet mukherjee": "sub-2",
  "rishav sha": "sub-3",
  "rittik mandal": "sub-4",
  "sourin bhunia": "sub-5",
  "suman bera": "sub-7",
  "sloke das": "sub-8",
  "ritav maity": "sub-9",
  "aryan das": "aryan",
  "aryan": "aryan",
};
const SHEET_ROLE_MAP: Record<string, string> = {
  GK: "GK", GOALKEEPER: "GK",
  CB: "CB", LCB: "LCB", RCB: "RCB", LB: "LB", RB: "RB", LWB: "LWB", RWB: "RWB",
  CDM: "CDM", DM: "CDM", CM: "CM", LCM: "LCM", RCM: "RCM",
  CAM: "CAM", AM: "CAM", LAM: "LAM", RAM: "RAM", LM: "LM", RM: "RM",
  LW: "LW", RW: "RW", CF: "CF", ST: "ST", SS: "CF",
};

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

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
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

function generateToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomHex(byteLen = 5): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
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

// ---------------- Supabase Storage Helpers (practice-photos) ----------------
async function storageUpload(fname: string, bytes: Uint8Array, contentType: string): Promise<boolean> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/practice-photos/${encodeURIComponent(fname)}`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": contentType,
      "x-upsert": "true",
    },
    body: bytes,
  });
  return res.ok;
}

async function storageDownload(fname: string): Promise<{ ok: boolean; bytes?: Uint8Array; contentType?: string }> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/practice-photos/${encodeURIComponent(fname)}`, {
    method: "GET",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    },
  });
  if (!res.ok) return { ok: false };
  const ab = await res.arrayBuffer();
  return {
    ok: true,
    bytes: new Uint8Array(ab),
    contentType: res.headers.get("content-type") ?? "image/jpeg",
  };
}

async function storageDeleteMany(fnames: string[]): Promise<void> {
  const clean = fnames.filter((f) => PRACTICE_PHOTO_NAME_RE.test(f));
  if (clean.length === 0) return;
  await fetch(`${SUPABASE_URL}/storage/v1/object/practice-photos`, {
    method: "DELETE",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: clean }),
  }).catch(() => {});
}

// ---------------- Types ----------------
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
  instagram_url?: string;
  contact?: string;
  availability?: string;
  sheet_positions?: string;
  updated_by: string | null;
  updated_at: string | null;
}

interface ArchiveRow {
  season: string;
  payload_json: Record<string, unknown> | null;
  updated_by: string | null;
  updated_at: string | null;
}

interface PracticeRow {
  id: string;
  title: string;
  session_date: string;
  focus: string;
  general_notes: string;
  player_notes_json: Array<Record<string, unknown>> | null;
  photos_json: Array<Record<string, unknown>> | null;
  sort_order: number;
  created_by: string | null;
  created_at: string | null;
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
    instagramUrl: row.instagram_url ?? "",
    contact: row.contact ?? "",
    availability: row.availability ?? "FIT",
    sheetPositions: row.sheet_positions ?? "",
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

function serializePracticeSession(row: PracticeRow) {
  return {
    id: row.id,
    title: row.title,
    sessionDate: row.session_date ?? "",
    focus: row.focus ?? "",
    generalNotes: row.general_notes ?? "",
    playerNotes: Array.isArray(row.player_notes_json) ? row.player_notes_json : [],
    photos: Array.isArray(row.photos_json) ? row.photos_json : [],
    sortOrder: Number(row.sort_order ?? 0),
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

function clampStat(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(99, Math.round(n)));
}

function extractPracticePhotoName(url: unknown): string | null {
  if (typeof url !== "string") return null;
  for (const prefix of ["/api/practice-photos/", "/practice-photos/"]) {
    if (url.startsWith(prefix)) {
      const fn = url.slice(prefix.length).split("?", 1)[0];
      return PRACTICE_PHOTO_NAME_RE.test(fn) ? fn : null;
    }
  }
  return null;
}

function normalizePracticePlayerNotes(raw: unknown): Array<{ playerId: string; tag: string; note: string }> {
  if (!Array.isArray(raw)) return [];
  const validTags = new Set(["", "Great", "Improved", "Focus", "Fitness", "Injury"]);
  const seen = new Set<string>();
  const out: Array<{ playerId: string; tag: string; note: string }> = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const pid = String(obj.playerId ?? "").trim().slice(0, 40);
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    const rawTag = String(obj.tag ?? "").trim().slice(0, 24);
    out.push({
      playerId: pid,
      tag: validTags.has(rawTag) ? rawTag : "",
      note: String(obj.note ?? "").trim().slice(0, 2000),
    });
  }
  return out;
}

async function normalizePracticePhotos(
  rawPhotos: unknown,
  existingPhotos: Array<Record<string, unknown>>,
  actorName: string,
  nowIso: string,
): Promise<{ photos: Array<Record<string, unknown>>; removedFiles: string[] }> {
  const existingById = new Map<string, Record<string, unknown>>();
  const oldFiles = new Set<string>();
  for (const p of existingPhotos) {
    if (!p || typeof p !== "object") continue;
    existingById.set(String(p.id ?? ""), p);
    const fn = extractPracticePhotoName(p.url);
    if (fn) oldFiles.add(fn);
  }

  const out: Array<Record<string, unknown>> = [];
  const keptFiles = new Set<string>();
  if (Array.isArray(rawPhotos)) {
    for (const item of rawPhotos.slice(0, MAX_PRACTICE_PHOTOS)) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const pid = String(obj.id ?? "").trim().slice(0, 40) || `ph-${randomHex(6)}`;
      const caption = String(obj.caption ?? "").trim().slice(0, 200);
      const existingFn = extractPracticePhotoName(obj.url);
      if (existingFn && oldFiles.has(existingFn)) {
        keptFiles.add(existingFn);
        const prev = existingById.get(pid) ?? {};
        out.push({
          id: pid,
          url: `/api/practice-photos/${existingFn}`,
          caption,
          uploadedBy: String(prev.uploadedBy ?? obj.uploadedBy ?? actorName).slice(0, 48),
          uploadedAt: String(prev.uploadedAt ?? obj.uploadedAt ?? nowIso).slice(0, 40),
        });
        continue;
      }

      const src = String(obj.dataUrl ?? (typeof obj.url === "string" && obj.url.startsWith("data:image/") ? obj.url : "")).trim();
      const match = PRACTICE_DATA_URL_RE.exec(src);
      if (!match) continue;
      const extRaw = match[1].toLowerCase();
      const ext = extRaw === "jpeg" || extRaw === "jpg" ? "jpg" : extRaw;
      const contentType = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(match[2]);
      } catch {
        continue;
      }
      if (bytes.length === 0 || bytes.length > MAX_PRACTICE_PHOTO_BYTES) continue;
      const fname = `ps-${Math.floor(Date.now() / 1000)}-${randomHex(5)}.${ext}`;
      const ok = await storageUpload(fname, bytes, contentType);
      if (!ok) continue;
      keptFiles.add(fname);
      out.push({
        id: pid,
        url: `/api/practice-photos/${fname}`,
        caption,
        uploadedBy: actorName.slice(0, 48),
        uploadedAt: nowIso,
      });
    }
  }

  const removedFiles = [...oldFiles].filter((f) => !keptFiles.has(f));
  return { photos: out, removedFiles };
}

// ---------------- Auth Helpers ----------------
async function cleanExpiredSessions(): Promise<void> {
  const nowIso = encodeURIComponent(new Date().toISOString());
  await rest(`sessions?expires_at=lte.${nowIso}`, { method: "DELETE" });
}

async function createSession(userId: number, remember: boolean): Promise<string> {
  await cleanExpiredSessions();
  const token = generateToken(32);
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

// Login-only edit_log (register / sign in / sign out)
async function logAuthEvent(userId: number | null, username: string, action: string, createdAt: string): Promise<void> {
  await rest("edit_log", {
    method: "POST",
    body: JSON.stringify({
      revision: 0,
      user_id: userId,
      username,
      action: action.slice(0, 80),
      created_at: createdAt,
    }),
  });
  const oldRes = await rest<Array<{ id: number }>>("edit_log?select=id&order=id.desc&offset=100&limit=50");
  if (oldRes.ok && oldRes.data && oldRes.data.length > 0) {
    const ids = oldRes.data.map((r) => r.id).join(",");
    await rest(`edit_log?id=in.(${ids})`, { method: "DELETE" });
  }
}

// ---------------- CSV / Google Sheet Sync ----------------
function parseCsvRows(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else if (ch !== "\r") {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => { obj[h] = (cols[idx] ?? "").trim(); });
    return obj;
  });
}

function sanitizeInstagramUrl(raw: string): string {
  const url = String(raw ?? "").trim();
  if (!url) return "";
  return /^https:\/\/(www\.)?instagram\.com\/[^\s]+$/i.test(url) ? url.slice(0, 260) : "";
}

function parseSheetPositions(raw: string): { first: string | null; rest: string[] } {
  const tokens = raw.split(/[,;/]+/).map((t) => t.trim().toUpperCase()).filter(Boolean);
  const mapped: string[] = [];
  for (const tok of tokens) {
    const r = SHEET_ROLE_MAP[tok];
    if (r && !mapped.includes(r)) mapped.push(r);
  }
  if (mapped.length === 0) return { first: null, rest: [] };
  return { first: mapped[0], rest: mapped.slice(1) };
}

function roleToPrimaryPos(role: string, fallback: string): string {
  const r = role.toUpperCase();
  if (r === "GK") return "GK";
  if (["CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB"].includes(r)) return "DEF";
  if (["ST", "CF", "LW", "RW"].includes(r)) return "FWD";
  if (["CDM", "CM", "LCM", "RCM", "CAM", "LAM", "RAM", "LM", "RM"].includes(r)) return "MID";
  return fallback;
}

async function syncPlayersFromSheet(actorName = "Google Sheet Sync") {
  const resp = await fetch(GOOGLE_SHEET_CSV_URL, {
    headers: { "User-Agent": "BenzofuryTacticalStudio/1.0" },
  });
  if (!resp.ok) {
    throw new Error(`Google Sheet fetch failed (${resp.status})`);
  }
  const csvText = (await resp.text()).replace(/^\uFEFF/, "");
  const rows = parseCsvRows(csvText);

  const pRes = await rest<PlayerRow[]>("players?select=*");
  const existingRows = pRes.ok && pRes.data ? pRes.data : [];
  const byId = new Map<string, PlayerRow>();
  const byName = new Map<string, string>();
  for (const r of existingRows) {
    byId.set(r.id, r);
    byName.set(r.full_name.trim().toLowerCase(), r.id);
  }

  let matched = 0;
  let updated = 0;
  const nowIso = new Date().toISOString();

  for (const row of rows) {
    const sheetName = (row["Names"] ?? "").trim();
    if (!sheetName) continue;
    const norm = sheetName.toLowerCase();
    const pid = SHEET_NAME_ALIASES[norm] ?? byName.get(norm);
    if (!pid || !byId.has(pid)) continue;
    matched++;
    const ex = byId.get(pid)!;

    const igUrl = sanitizeInstagramUrl(row["Instagram Links"] ?? "");
    const contact = (row["Contact"] ?? "").replace(/[^\d+\-\s()]/g, "").trim().slice(0, 32);
    const availRaw = (row["Availability"] ?? "").trim().toUpperCase();
    const availability = VALID_AVAILABILITY.has(availRaw) ? availRaw : (ex.availability ?? "FIT");
    const rawPos = (row["Positions"] ?? "").trim().slice(0, 80);

    let specificRole = ex.specific_role;
    let secondaryPos = ex.secondary_pos;
    let primaryPos = ex.primary_pos;
    if (rawPos) {
      const parsed = parseSheetPositions(rawPos);
      if (parsed.first) {
        specificRole = parsed.first;
        secondaryPos = parsed.rest.join(", ");
        primaryPos = roleToPrimaryPos(parsed.first, primaryPos);
      }
    }
    const fullName = pid === "aryan" && sheetName ? sheetName : ex.full_name;
    const changed =
      fullName !== ex.full_name ||
      primaryPos !== ex.primary_pos ||
      specificRole !== ex.specific_role ||
      secondaryPos !== ex.secondary_pos ||
      igUrl !== (ex.instagram_url ?? "") ||
      contact !== (ex.contact ?? "") ||
      availability !== (ex.availability ?? "FIT") ||
      rawPos !== (ex.sheet_positions ?? "");
    if (changed) {
      await rest(`players?id=eq.${encodeURIComponent(pid)}`, {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName,
          primary_pos: primaryPos,
          specific_role: specificRole,
          secondary_pos: secondaryPos,
          instagram_url: igUrl,
          contact,
          availability,
          sheet_positions: rawPos,
          updated_by: actorName,
          updated_at: nowIso,
        }),
      });
      updated++;
    }
  }

  const freshRes = await rest<PlayerRow[]>("players?select=*");
  const players = (freshRes.ok && freshRes.data ? freshRes.data : []).sort(
    (a, b) => (POS_ORDER[a.primary_pos] ?? 4) - (POS_ORDER[b.primary_pos] ?? 4) || a.full_name.localeCompare(b.full_name),
  );
  return { ok: true, matched, updated, syncedAt: nowIso, players: players.map(serializePlayer) };
}

// ---------------- AI Coach (Gemini + Fallback) ----------------
const MSL_GROUPS: Record<string, Array<{ slot: string; name: string; isBenzo?: boolean }>> = {
  A: [{ slot: "A1", name: "Intercity" }, { slot: "A2", name: "Cosmic" }, { slot: "A3", name: "Cobra" }],
  B: [{ slot: "B1", name: "Zenyx" }, { slot: "B2", name: "Mariners" }, { slot: "B3", name: "Unemployed" }],
  C: [{ slot: "C1", name: "Benzo", isBenzo: true }, { slot: "C2", name: "Monks" }, { slot: "C3", name: "Jager" }],
  D: [{ slot: "D1", name: "Drakes" }, { slot: "D2", name: "Blitz" }, { slot: "D3", name: "Timber" }],
};
const MSL_FIXTURES = [
  { id: 1, group: "A", s1: "A1", s2: "A2", t1: "Intercity", t2: "Cosmic" },
  { id: 2, group: "B", s1: "B1", s2: "B2", t1: "Zenyx", t2: "Mariners" },
  { id: 3, group: "C", s1: "C1", s2: "C2", t1: "Benzo", t2: "Monks" },
  { id: 4, group: "D", s1: "D1", s2: "D2", t1: "Drakes", t2: "Blitz" },
  { id: 5, group: "A", s1: "A2", s2: "A3", t1: "Cosmic", t2: "Cobra" },
  { id: 6, group: "B", s1: "B2", s2: "B3", t1: "Mariners", t2: "Unemployed" },
  { id: 7, group: "C", s1: "C2", s2: "C3", t1: "Monks", t2: "Jager" },
  { id: 8, group: "D", s1: "D2", s2: "D3", t1: "Blitz", t2: "Timber" },
  { id: 9, group: "A", s1: "A1", s2: "A3", t1: "Intercity", t2: "Cobra" },
  { id: 10, group: "B", s1: "B1", s2: "B3", t1: "Zenyx", t2: "Unemployed" },
  { id: 11, group: "C", s1: "C1", s2: "C3", t1: "Benzo", t2: "Jager" },
  { id: 12, group: "D", s1: "D1", s2: "D3", t1: "Drakes", t2: "Timber" },
];

function buildStandingsSummary(board: Record<string, unknown> | null): string {
  const t = (board?.tournament2027 ?? {}) as Record<string, unknown>;
  const scores = (t.scores ?? {}) as Record<string, { s1?: unknown; s2?: unknown }>;
  const lines: string[] = [];
  for (const gk of ["A", "B", "C", "D"]) {
    const map: Record<string, { name: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }> = {};
    for (const tm of MSL_GROUPS[gk]) map[tm.slot] = { name: tm.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    for (const m of MSL_FIXTURES) {
      if (m.group !== gk) continue;
      const sc = scores[String(m.id)];
      if (!sc || sc.s1 === "" || sc.s2 === "" || sc.s1 == null || sc.s2 == null) continue;
      const g1 = Number(sc.s1), g2 = Number(sc.s2);
      if (Number.isNaN(g1) || Number.isNaN(g2)) continue;
      const a = map[m.s1], b = map[m.s2];
      a.p++; b.p++; a.gf += g1; a.ga += g2; b.gf += g2; b.ga += g1;
      if (g1 > g2) { a.w++; a.pts += 3; b.l++; }
      else if (g2 > g1) { b.w++; b.pts += 3; a.l++; }
      else { a.d++; b.d++; a.pts += 1; b.pts += 1; }
    }
    const sorted = Object.values(map).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
    lines.push(`Group ${gk}: ` + sorted.map((x) => `${x.name} ${x.pts}pts (${x.p}P GD:${x.gf - x.ga})`).join(", "));
  }
  lines.push("Knockouts: QF1 A1vC2, QF2 B1vD2, QF3 C1vA2, QF4 D1vB2 -> SF1 QF1vQF2, SF2 QF3vQF4 -> Final.");
  return lines.join("\n");
}

function fallbackCustomPlay(prompt: string) {
  const title = prompt.slice(0, 42) || "Custom Tactical Move";
  const lower = prompt.toLowerCase();
  const category = lower.includes("corner") || lower.includes("free kick") || lower.includes("set piece")
    ? "Set-Piece"
    : lower.includes("press")
    ? "Pressing"
    : lower.includes("build") || lower.includes("back")
    ? "Build-Up"
    : "Attacking";
  return {
    id: `play-${Date.now()}`,
    name: title.charAt(0).toUpperCase() + title.slice(1),
    category,
    summary: `Custom ${category.toLowerCase()} play tailored for: ${prompt}`,
    steps: [
      "Establish spacing and draw pressure toward the ball-side flank.",
      "Trigger a sharp forward run into the vacated half-space channel.",
      "Deliver the final ball across the penalty spot for the arriving finisher.",
    ],
    frames: [
      { ball: { x: 50, y: 72 }, spots: [{ x: 50, y: 90 }, { x: 25, y: 74 }, { x: 50, y: 76 }, { x: 75, y: 74 }, { x: 38, y: 60 }, { x: 62, y: 60 }, { x: 18, y: 46 }, { x: 50, y: 48 }, { x: 82, y: 46 }, { x: 50, y: 34 }, { x: 50, y: 20 }] },
      { ball: { x: 66, y: 38 }, spots: [{ x: 50, y: 88 }, { x: 28, y: 66 }, { x: 50, y: 66 }, { x: 74, y: 62 }, { x: 40, y: 50 }, { x: 66, y: 40 }, { x: 24, y: 28 }, { x: 54, y: 34 }, { x: 86, y: 24 }, { x: 58, y: 22 }, { x: 44, y: 18 }] },
      { ball: { x: 52, y: 15 }, spots: [{ x: 50, y: 85 }, { x: 30, y: 62 }, { x: 50, y: 62 }, { x: 72, y: 58 }, { x: 42, y: 44 }, { x: 64, y: 34 }, { x: 28, y: 18 }, { x: 50, y: 22 }, { x: 84, y: 14 }, { x: 54, y: 13 }, { x: 42, y: 12 }] },
    ],
  };
}

// ---------------- Signed Stateless AI Confirmation Tokens ----------------
async function hmacSignHex(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SERVICE_ROLE_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

function toBase64Url(str: string): string {
  return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64url: string): string {
  let b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  return decodeURIComponent(escape(atob(b64)));
}

async function createSignedConfirm(userId: number, tool: string, label: string, detail: string, args: Record<string, unknown>) {
  const payload = { userId, tool, label, args, exp: Date.now() + 10 * 60 * 1000 };
  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = await hmacSignHex(encoded);
  return { id: `${encoded}.${sig}`, label, detail };
}

async function verifySignedConfirm(confirmId: string, userId: number): Promise<{ tool: string; label: string; args: Record<string, unknown> } | null> {
  const dot = confirmId.indexOf(".");
  if (dot <= 0) return null;
  const encoded = confirmId.slice(0, dot);
  const sig = confirmId.slice(dot + 1);
  const expected = await hmacSignHex(encoded);
  if (!timingSafeEqualHex(sig, expected)) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(encoded));
    if (!parsed || parsed.userId !== userId || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return { tool: String(parsed.tool), label: String(parsed.label || ""), args: (parsed.args && typeof parsed.args === "object") ? parsed.args : {} };
  } catch {
    return null;
  }
}

// ---------------- Calendar Helpers (Stored in board_state.calendar) ----------------
function ensureCalendar(board: Record<string, unknown>): {
  events: Array<Record<string, unknown>>;
  fixtureSchedule: Record<string, { date: string; time?: string; venue?: string }>;
} {
  if (!board.calendar || typeof board.calendar !== "object" || Array.isArray(board.calendar)) {
    board.calendar = { events: [], fixtureSchedule: {} };
  }
  const cal = board.calendar as Record<string, unknown>;
  if (!Array.isArray(cal.events)) cal.events = [];
  if (!cal.fixtureSchedule || typeof cal.fixtureSchedule !== "object" || Array.isArray(cal.fixtureSchedule)) {
    cal.fixtureSchedule = {};
  }
  return cal as {
    events: Array<Record<string, unknown>>;
    fixtureSchedule: Record<string, { date: string; time?: string; venue?: string }>;
  };
}

async function saveBoardStateByAi(board: Record<string, unknown>, user: UserRow, action: string): Promise<boolean> {
  const current = await getBoardMeta();
  const nextRev = Number(current?.revision ?? 0) + 1;
  const nowIso = new Date().toISOString();
  const updRes = await rest<BoardStateRow[]>("board_state?id=eq.1", {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      payload_json: board,
      revision: nextRev,
      updated_by_user_id: user.id,
      updated_by_name: `${user.display_name} (via AI)`,
      updated_at: nowIso,
      last_action: action.slice(0, 160),
    }),
  });
  return updRes.ok && Boolean(updRes.data && updRes.data[0]);
}

function findMslFixture(query: string, fixtureId?: number) {
  if (fixtureId) {
    const byId = MSL_FIXTURES.find((f) => f.id === Number(fixtureId));
    if (byId) return byId;
  }
  const q = String(query || "").toLowerCase();
  if (!q) return null;
  for (const fx of MSL_FIXTURES) {
    const a = fx.t1.toLowerCase();
    const b = fx.t2.toLowerCase();
    const aMatch = q.includes(a) || (a === "benzo" && q.includes("benzofury"));
    const bMatch = q.includes(b) || (b === "benzo" && q.includes("benzofury"));
    if (aMatch && bMatch) return fx;
  }
  return null;
}

function todayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeIsoDate(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return "";
}

function normalizeTime24(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(s);
  if (!m) return "";
  let h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  const ap = (m[3] ?? "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return "";
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function buildCalendarSummary(board: Record<string, unknown>, practiceSlides: PracticeRow[]): string {
  const cal = ensureCalendar(board);
  const lines: string[] = [];
  for (const ev of cal.events) {
    if (!ev || !ev.date) continue;
    lines.push(`[EVENT id=${ev.id}] ${ev.date}${ev.time ? " " + ev.time : ""} | ${String(ev.type || "event").toUpperCase()} | ${ev.title}${ev.venue ? " @ " + ev.venue : ""}${ev.notes ? " (" + ev.notes + ")" : ""}`);
  }
  for (const fx of MSL_FIXTURES) {
    const sch = cal.fixtureSchedule[String(fx.id)];
    if (sch && sch.date) {
      lines.push(`[FIXTURE id=${fx.id}] ${sch.date}${sch.time ? " " + sch.time : ""} | MATCH | ${fx.t1} vs ${fx.t2} (Group ${fx.group})${sch.venue ? " @ " + sch.venue : ""}`);
    }
  }
  for (const ps of practiceSlides) {
    if (ps.session_date) {
      lines.push(`[PRACTICE_SLIDE id=${ps.id}] ${ps.session_date} | PRACTICE | ${ps.title}${ps.focus ? " (" + ps.focus + ")" : ""}`);
    }
  }
  lines.sort();
  return lines.length > 0 ? lines.join("\n") : "No calendar events or fixture dates scheduled yet.";
}

const AI_CALENDAR_TOOLS = [
  {
    function_declarations: [
      {
        name: "calendar_list",
        description: "List scheduled calendar events, MSL 2027 fixture dates, and saved practice session slides.",
        parameters: {
          type: "OBJECT",
          properties: {
            filter: { type: "STRING", description: "Optional filter: ALL, match, practice, or event" },
          },
        },
      },
      {
        name: "calendar_add",
        description: "Add a new custom match/friendly, scheduled practice session, or team event to the Calendar.",
        parameters: {
          type: "OBJECT",
          properties: {
            type: { type: "STRING", description: "One of: match, practice, event" },
            title: { type: "STRING", description: "Short clear title, e.g. Friendly vs Jager FC, Team Meeting" },
            date: { type: "STRING", description: "Date in YYYY-MM-DD format" },
            time: { type: "STRING", description: "Optional 24h time in HH:MM format" },
            venue: { type: "STRING", description: "Optional ground or venue name" },
            notes: { type: "STRING", description: "Optional extra notes" },
          },
          required: ["type", "title", "date"],
        },
      },
      {
        name: "calendar_update",
        description: "Edit or move an existing custom calendar event matched by its title or id.",
        parameters: {
          type: "OBJECT",
          properties: {
            matchTitle: { type: "STRING", description: "Existing event title (or partial title) or id to find" },
            title: { type: "STRING", description: "New title (optional)" },
            type: { type: "STRING", description: "New type: match, practice, event (optional)" },
            date: { type: "STRING", description: "New date YYYY-MM-DD (optional)" },
            time: { type: "STRING", description: "New time HH:MM (optional)" },
            venue: { type: "STRING", description: "New venue (optional)" },
            notes: { type: "STRING", description: "New notes (optional)" },
          },
          required: ["matchTitle"],
        },
      },
      {
        name: "calendar_schedule_fixture",
        description: "Set or update the date, kickoff time, and venue of an official MSL 2027 group fixture (e.g. Benzo vs Monks, Benzo vs Jager, Intercity vs Cosmic).",
        parameters: {
          type: "OBJECT",
          properties: {
            fixtureId: { type: "NUMBER", description: "Fixture ID (1..12) if known" },
            matchQuery: { type: "STRING", description: "Team names, e.g. 'Benzo vs Monks'" },
            date: { type: "STRING", description: "Date YYYY-MM-DD" },
            time: { type: "STRING", description: "Optional time HH:MM" },
            venue: { type: "STRING", description: "Optional venue" },
          },
          required: ["date"],
        },
      },
      {
        name: "calendar_delete",
        description: "Request user confirmation before deleting a custom calendar event OR clearing an official MSL 2027 fixture date.",
        parameters: {
          type: "OBJECT",
          properties: {
            targetTitle: { type: "STRING", description: "Event title or fixture teams like 'Benzo vs Monks'" },
            fixtureId: { type: "NUMBER", description: "Optional MSL fixture ID (1..12)" },
          },
          required: ["targetTitle"],
        },
      },
    ],
  },
];

async function executeCalendarTool(
  name: string,
  args: Record<string, unknown>,
  board: Record<string, unknown>,
  user: UserRow,
  practiceSlides: PracticeRow[],
): Promise<{ result: Record<string, unknown>; action?: string; refreshBoard?: boolean; pendingConfirmation?: { id: string; label: string; detail: string } }> {
  const cal = ensureCalendar(board);

  if (name === "calendar_list") {
    return { result: { calendar: buildCalendarSummary(board, practiceSlides) } };
  }

  if (name === "calendar_add") {
    const rawType = String(args.type ?? "event").toLowerCase().trim();
    const type = (rawType === "match" || rawType === "practice" || rawType === "event") ? rawType : "event";
    const title = String(args.title ?? "").trim().slice(0, 90);
    const date = normalizeIsoDate(args.date);
    if (!title || !date) return { result: { error: "Need a valid title and date (YYYY-MM-DD)." } };
    const time = normalizeTime24(args.time);
    const venue = String(args.venue ?? "").trim().slice(0, 80);
    const notes = String(args.notes ?? "").trim().slice(0, 600);
    const ev = { id: `cal-${Date.now()}-${randomHex(3)}`, type, title, date, time, venue, notes };
    cal.events.push(ev);
    const action = `Added ${type}: ${title} on ${date}${time ? " " + time : ""}`;
    await saveBoardStateByAi(board, user, action);
    return { result: { ok: true, event: ev }, action, refreshBoard: true };
  }

  if (name === "calendar_update") {
    const q = String(args.matchTitle ?? "").trim().toLowerCase();
    const ev = cal.events.find((e) =>
      String(e.id ?? "").toLowerCase() === q ||
      String(e.title ?? "").toLowerCase() === q ||
      String(e.title ?? "").toLowerCase().includes(q),
    );
    if (!ev) return { result: { error: `No calendar event matching "${args.matchTitle}" found.` } };
    if (args.title) ev.title = String(args.title).trim().slice(0, 90);
    if (args.type) {
      const rt = String(args.type).toLowerCase().trim();
      if (rt === "match" || rt === "practice" || rt === "event") ev.type = rt;
    }
    if (args.date) {
      const nd = normalizeIsoDate(args.date);
      if (nd) ev.date = nd;
    }
    if (args.time !== undefined && args.time !== "") ev.time = normalizeTime24(args.time);
    if (args.venue !== undefined) ev.venue = String(args.venue).trim().slice(0, 80);
    if (args.notes !== undefined) ev.notes = String(args.notes).trim().slice(0, 600);
    const action = `Updated calendar: ${ev.title} (${ev.date}${ev.time ? " " + ev.time : ""})`;
    await saveBoardStateByAi(board, user, action);
    return { result: { ok: true, event: ev }, action, refreshBoard: true };
  }

  if (name === "calendar_schedule_fixture") {
    const fx = findMslFixture(String(args.matchQuery ?? ""), args.fixtureId ? Number(args.fixtureId) : undefined);
    const date = normalizeIsoDate(args.date);
    if (!fx) return { result: { error: "Could not identify which MSL 2027 fixture to schedule." } };
    if (!date) return { result: { error: "Please provide a valid date in YYYY-MM-DD format." } };
    const time = normalizeTime24(args.time);
    const venue = String(args.venue ?? "").trim().slice(0, 80);
    cal.fixtureSchedule[String(fx.id)] = { date, time, venue };
    const action = `Scheduled ${fx.t1} vs ${fx.t2} on ${date}${time ? " " + time : ""}`;
    await saveBoardStateByAi(board, user, action);
    return { result: { ok: true, fixture: fx, schedule: cal.fixtureSchedule[String(fx.id)] }, action, refreshBoard: true };
  }

  if (name === "calendar_delete") {
    const q = String(args.targetTitle ?? "").trim().toLowerCase();
    const customMatch = cal.events.find((e) =>
      String(e.id ?? "").toLowerCase() === q ||
      String(e.title ?? "").toLowerCase() === q ||
      (q.length >= 2 && String(e.title ?? "").toLowerCase().includes(q)),
    );
    if (customMatch) {
      const conf = await createSignedConfirm(
        user.id,
        "calendar_delete",
        `Delete "${customMatch.title}" (${customMatch.date})`,
        "This removes the event from the shared team calendar.",
        { kind: "custom", eventId: customMatch.id, title: customMatch.title },
      );
      return { result: { needsConfirmation: true, message: conf.label }, pendingConfirmation: conf };
    }
    const fx = findMslFixture(String(args.targetTitle ?? ""), args.fixtureId ? Number(args.fixtureId) : undefined);
    if (fx && cal.fixtureSchedule[String(fx.id)]) {
      const conf = await createSignedConfirm(
        user.id,
        "calendar_delete",
        `Clear date for "${fx.t1} vs ${fx.t2}"`,
        "This removes the scheduled date from the calendar (the fixture itself remains).",
        { kind: "fixture", fixtureId: fx.id, title: `${fx.t1} vs ${fx.t2}` },
      );
      return { result: { needsConfirmation: true, message: conf.label }, pendingConfirmation: conf };
    }
    return { result: { error: `No scheduled event or fixture matching "${args.targetTitle}" found.` } };
  }

  return { result: { error: `Unknown tool: ${name}` } };
}

async function callGemini(systemPrompt: string, userParts: Array<Record<string, unknown>>): Promise<string | null> {
  if (!GEMINI_API_KEY) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: userParts }],
      generationConfig: { temperature: 0.45, maxOutputTokens: 1024 },
    }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === "string" ? text.trim() : null;
}

async function callGeminiWithTools(
  systemPrompt: string,
  userParts: Array<Record<string, unknown>>,
  board: Record<string, unknown>,
  user: UserRow,
  practiceSlides: PracticeRow[],
): Promise<{
  ok: boolean;
  reply: string;
  actions: string[];
  refreshBoard: boolean;
  pendingConfirmation: { id: string; label: string; detail: string } | null;
} | null> {
  if (!GEMINI_API_KEY) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const contents: Array<Record<string, unknown>> = [{ role: "user", parts: userParts }];
  const actions: string[] = [];
  let refreshBoard = false;
  let pendingConfirmation: { id: string; label: string; detail: string } | null = null;
  let reply = "";

  for (let round = 0; round < 3; round++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools: AI_CALENDAR_TOOLS,
        generationConfig: { temperature: 0.35, maxOutputTokens: 1024 },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const parts = json?.candidates?.[0]?.content?.parts ?? [];
    if (!Array.isArray(parts) || parts.length === 0) break;
    contents.push({ role: "model", parts });

    const fnCalls = parts.filter((p: Record<string, unknown>) => p.functionCall).map((p: Record<string, unknown>) => p.functionCall as { name: string; args?: Record<string, unknown> });
    const textParts = parts.filter((p: Record<string, unknown>) => typeof p.text === "string").map((p: Record<string, unknown>) => p.text as string);
    if (textParts.length > 0) reply = textParts.join("\n").trim();
    if (fnCalls.length === 0) break;

    const fnResponses: Array<Record<string, unknown>> = [];
    for (const fc of fnCalls) {
      const out = await executeCalendarTool(fc.name, fc.args ?? {}, board, user, practiceSlides);
      if (out.action) actions.push(out.action);
      if (out.refreshBoard) refreshBoard = true;
      if (out.pendingConfirmation) pendingConfirmation = out.pendingConfirmation;
      fnResponses.push({ functionResponse: { name: fc.name, response: { result: out.result } } });
    }
    contents.push({ role: "user", parts: fnResponses });
  }

  if (!reply) {
    if (pendingConfirmation) reply = `Please confirm: ${pendingConfirmation.label}?`;
    else if (actions.length > 0) reply = "Done! " + actions.join("; ");
    else reply = "Done!";
  }
  return { ok: true, reply, actions, refreshBoard, pendingConfirmation };
}

// ---------------- Body & Route Helpers ----------------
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
          return jsonResponse(409, { error: "That username is already registered. Please sign in instead." });
        }
        return jsonResponse(500, { error: "Could not register account." });
      }
      const user = insertRes.data[0];
      const token = await createSession(user.id, remember);
      await logAuthEvent(user.id, user.display_name, "Registered account", new Date().toISOString());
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
      await logAuthEvent(row.id, row.display_name, "Signed in", new Date().toISOString());
      return jsonResponse(
        200,
        { user: serializeUser(row) },
        { "Set-Cookie": makeSessionCookie(token, remember) },
      );
    }

    // POST /auth/logout
    if (method === "POST" && route === "/auth/logout") {
      const user = await getAuthenticatedUser(req);
      const token = parseSessionToken(req);
      if (token) {
        await rest(`sessions?token=eq.${encodeURIComponent(token)}`, { method: "DELETE" });
      }
      if (user) {
        await logAuthEvent(user.id, user.display_name, "Signed out", new Date().toISOString());
      }
      return jsonResponse(200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
    }

    // GET /export-png/:fname (HMAC-signed 10-min attachment download for mobile browsers — no cookie needed)
    if (method === "GET" && route.startsWith("/export-png/")) {
      const fname = decodeURIComponent(route.slice("/export-png/".length)).trim();
      if (!/^exp-[a-zA-Z0-9_-]+\.png$/.test(fname)) {
        return jsonResponse(400, { error: "Invalid export filename." });
      }
      const dlNameRaw = (url.searchParams.get("name") ?? "benzofury-export.png").trim();
      const dlName = dlNameRaw.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80) || "benzofury-export.png";
      const exp = Number(url.searchParams.get("exp") ?? "0");
      const sig = (url.searchParams.get("sig") ?? "").trim();
      if (!Number.isFinite(exp) || exp < Date.now() || !sig) {
        return jsonResponse(403, { error: "Download link expired. Please export again." });
      }
      const expected = await hmacSignHex(`export:${fname}:${dlName}:${exp}`);
      if (!timingSafeEqualHex(sig, expected)) {
        return jsonResponse(403, { error: "Invalid download signature." });
      }
      const dl = await storageDownload(fname);
      if (!dl.ok || !dl.bytes) {
        return jsonResponse(404, { error: "Export file not found." });
      }
      return new Response(dl.bytes, {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": `attachment; filename="${dlName}"`,
          "Cache-Control": "private, max-age=300",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // Authenticated routes below
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return jsonResponse(401, { error: "Authentication required." });
    }

    // POST /export-png (stores PNG briefly and returns signed attachment download URL)
    if (method === "POST" && route === "/export-png") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const rawUrl = String(data.dataUrl ?? "").trim();
      const rawName = String(data.filename ?? "benzofury-export.png").trim();
      const dlName = rawName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80) || "benzofury-export.png";
      const match = /^data:image\/png;base64,(.+)$/is.exec(rawUrl);
      if (!match) return jsonResponse(400, { error: "Expected a PNG data URL." });
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(match[1]);
      } catch {
        return jsonResponse(400, { error: "Invalid PNG encoding." });
      }
      if (!bytes.length || bytes.length > MAX_PRACTICE_PHOTO_BYTES) {
        return jsonResponse(400, { error: "PNG file size is invalid." });
      }
      const fname = `exp-${Math.floor(Date.now() / 1000)}-${randomHex(5)}.png`;
      if (!(await storageUpload(fname, bytes, "image/png"))) {
        return jsonResponse(500, { error: "Could not store export PNG." });
      }
      const exp = Date.now() + 10 * 60 * 1000;
      const sig = await hmacSignHex(`export:${fname}:${dlName}:${exp}`);
      return jsonResponse(200, {
        ok: true,
        url: `/api/export-png/${encodeURIComponent(fname)}?name=${encodeURIComponent(dlName)}&exp=${exp}&sig=${sig}`,
      });
    }

    // GET /practice-photos/:fname (authenticated Storage proxy)
    if (method === "GET" && route.startsWith("/practice-photos/")) {
      const fname = decodeURIComponent(route.slice("/practice-photos/".length)).trim();
      if (!PRACTICE_PHOTO_NAME_RE.test(fname)) {
        return jsonResponse(400, { error: "Invalid photo filename." });
      }
      const dl = await storageDownload(fname);
      if (!dl.ok || !dl.bytes) {
        return jsonResponse(404, { error: "Photo not found." });
      }
      return new Response(dl.bytes, {
        status: 200,
        headers: {
          "Content-Type": dl.contentType ?? "image/jpeg",
          "Cache-Control": "private, max-age=86400",
          "X-Content-Type-Options": "nosniff",
        },
      });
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

    // PUT /state (does NOT spam edit_log — login-only log)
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

    // POST /players/sync-sheet
    if (method === "POST" && route === "/players/sync-sheet") {
      const result = await syncPlayersFromSheet(user.display_name);
      return jsonResponse(200, result);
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
      if (!existing) return jsonResponse(404, { error: "Player not found." });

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

      const availRaw = String(data.availability ?? existing.availability ?? "FIT").trim().toUpperCase();
      const availability = VALID_AVAILABILITY.has(availRaw) ? availRaw : "FIT";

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
          availability,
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
      if (!updated) return jsonResponse(500, { error: "Could not update player profile." });
      return jsonResponse(200, { player: serializePlayer(updated) });
    }

    // GET /archive
    if (method === "GET" && route === "/archive") {
      const res = await rest<ArchiveRow[]>("season_archive?select=*&order=season.asc");
      const seasons: Record<string, unknown> = {};
      for (const r of (res.ok && res.data ? res.data : [])) {
        const p = (r.payload_json ?? {}) as Record<string, unknown>;
        seasons[r.season] = {
          season: r.season,
          summary: String(p.summary ?? ""),
          photos: Array.isArray(p.photos) ? p.photos : [],
          matches: Array.isArray(p.matches) ? p.matches : [],
          players: Array.isArray(p.players) ? p.players : [],
          updatedBy: r.updated_by,
          updatedAt: r.updated_at,
        };
      }
      return jsonResponse(200, { seasons });
    }

    // PUT /archive/:season
    if (method === "PUT" && route.startsWith("/archive/")) {
      const season = decodeURIComponent(route.slice("/archive/".length)).trim();
      if (!VALID_ARCHIVE_SEASONS.has(season)) {
        return jsonResponse(400, { error: "Season must be 2025 or 2026." });
      }
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const payload = {
        summary: String(data.summary ?? "").trim().slice(0, 500),
        photos: Array.isArray(data.photos) ? data.photos.slice(0, 30) : [],
        matches: Array.isArray(data.matches) ? data.matches.slice(0, 100) : [],
        players: Array.isArray(data.players) ? data.players.slice(0, 80) : [],
      };
      const nowIso = new Date().toISOString();
      await rest("season_archive?on_conflict=season", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({
          season,
          payload_json: payload,
          updated_by: user.display_name,
          updated_at: nowIso,
        }),
      });
      return jsonResponse(200, {
        season: { season, ...payload, updatedBy: user.display_name, updatedAt: nowIso },
      });
    }

    // GET /practice-sessions
    if (method === "GET" && route === "/practice-sessions") {
      const res = await rest<PracticeRow[]>(
        "practice_sessions?select=*&order=sort_order.asc,created_at.asc",
      );
      return jsonResponse(200, {
        sessions: (res.ok && res.data ? res.data : []).map(serializePracticeSession),
      });
    }

    // POST /practice-sessions
    if (method === "POST" && route === "/practice-sessions") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const existingRes = await rest<Array<{ sort_order: number }>>(
        "practice_sessions?select=sort_order&order=sort_order.desc",
      );
      const list = existingRes.ok && existingRes.data ? existingRes.data : [];
      const nextOrder = list.length > 0 ? Number(list[0].sort_order ?? 0) + 1 : 0;
      const nextNum = list.length + 1;

      const nowIso = new Date().toISOString();
      const sid = `ps-${randomHex(6)}`;
      const title = String(data.title ?? "").trim().slice(0, 80) || `Practice Session ${nextNum}`;
      const sessionDate = String(data.sessionDate ?? "").trim().slice(0, 20);
      const focus = String(data.focus ?? "").trim().slice(0, 80);
      const generalNotes = String(data.generalNotes ?? "").trim().slice(0, 4000);
      const playerNotes = normalizePracticePlayerNotes(data.playerNotes);
      const { photos } = await normalizePracticePhotos(data.photos, [], user.display_name, nowIso);

      const insRes = await rest<PracticeRow[]>("practice_sessions", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          id: sid,
          title,
          session_date: sessionDate,
          focus,
          general_notes: generalNotes,
          player_notes_json: playerNotes,
          photos_json: photos,
          sort_order: nextOrder,
          created_by: user.display_name,
          created_at: nowIso,
          updated_by: user.display_name,
          updated_at: nowIso,
        }),
      });
      const created = insRes.ok && insRes.data && insRes.data[0] ? insRes.data[0] : null;
      if (!created) return jsonResponse(500, { error: "Could not save practice session." });
      return jsonResponse(201, { session: serializePracticeSession(created) });
    }

    // PUT /practice-sessions/:id
    if (method === "PUT" && route.startsWith("/practice-sessions/")) {
      const sid = decodeURIComponent(route.slice("/practice-sessions/".length)).trim();
      if (!sid || sid.includes("/") || sid.length > 48) {
        return jsonResponse(400, { error: "Invalid session ID." });
      }
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;

      const exRes = await rest<PracticeRow[]>(
        `practice_sessions?select=*&id=eq.${encodeURIComponent(sid)}&limit=1`,
      );
      const ex = exRes.ok && exRes.data && exRes.data[0] ? exRes.data[0] : null;
      if (!ex) return jsonResponse(404, { error: "Practice session not found." });

      const nowIso = new Date().toISOString();
      const existingPhotos = Array.isArray(ex.photos_json) ? ex.photos_json : [];
      let photos = existingPhotos;
      let removedFiles: string[] = [];
      if ("photos" in data) {
        const resPh = await normalizePracticePhotos(data.photos, existingPhotos, user.display_name, nowIso);
        photos = resPh.photos;
        removedFiles = resPh.removedFiles;
      }

      const updRes = await rest<PracticeRow[]>(`practice_sessions?id=eq.${encodeURIComponent(sid)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          title: String(data.title ?? ex.title).trim().slice(0, 80) || ex.title,
          session_date: String(data.sessionDate ?? ex.session_date).trim().slice(0, 20),
          focus: String(data.focus ?? ex.focus).trim().slice(0, 80),
          general_notes: String(data.generalNotes ?? ex.general_notes).trim().slice(0, 4000),
          player_notes_json: "playerNotes" in data ? normalizePracticePlayerNotes(data.playerNotes) : ex.player_notes_json,
          photos_json: photos,
          updated_by: user.display_name,
          updated_at: nowIso,
        }),
      });
      const updated = updRes.ok && updRes.data && updRes.data[0] ? updRes.data[0] : null;
      if (!updated) return jsonResponse(500, { error: "Could not update practice session." });
      if (removedFiles.length > 0) await storageDeleteMany(removedFiles);
      return jsonResponse(200, { session: serializePracticeSession(updated) });
    }

    // DELETE /practice-sessions/:id
    if (method === "DELETE" && route.startsWith("/practice-sessions/")) {
      const sid = decodeURIComponent(route.slice("/practice-sessions/".length)).trim();
      if (!sid || sid.includes("/") || sid.length > 48) {
        return jsonResponse(400, { error: "Invalid session ID." });
      }
      const exRes = await rest<PracticeRow[]>(
        `practice_sessions?select=*&id=eq.${encodeURIComponent(sid)}&limit=1`,
      );
      const ex = exRes.ok && exRes.data && exRes.data[0] ? exRes.data[0] : null;
      if (!ex) return jsonResponse(404, { error: "Practice session not found." });
      const existingPhotos = Array.isArray(ex.photos_json) ? ex.photos_json : [];
      const toDelete = existingPhotos.map((p) => extractPracticePhotoName(p?.url)).filter((x): x is string => Boolean(x));

      await rest(`practice_sessions?id=eq.${encodeURIComponent(sid)}`, { method: "DELETE" });
      if (toDelete.length > 0) await storageDeleteMany(toDelete);
      return jsonResponse(200, { ok: true });
    }

    // GET /ai/status
    if (method === "GET" && route === "/ai/status") {
      return jsonResponse(200, {
        mode: GEMINI_API_KEY ? "gemini" : "builtin",
        model: GEMINI_API_KEY ? GEMINI_MODEL : "built-in",
        configured: Boolean(GEMINI_API_KEY),
      });
    }

    // POST /ai/play
    if (method === "POST" && route === "/ai/play") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const prompt = String(data.prompt ?? "").trim().slice(0, 240);
      if (!prompt) return jsonResponse(400, { error: "Please describe the play you want AI to create." });
      if (!GEMINI_API_KEY) {
        return jsonResponse(200, { ok: true, mode: "builtin", play: fallbackCustomPlay(prompt) });
      }
      const sys = `You are a football tactical coach for Benzofury FC. Return STRICT JSON ONLY (no markdown fences) matching: {"name":"short title","category":"Build-Up|Attacking|Pressing|Set-Piece","summary":"1-2 sentences","steps":["step1","step2","step3"],"frames":[{"ball":{"x":50,"y":72},"spots":[{"x":50,"y":90},...11 spots total (x,y in 6..94)]}, frame2, frame3]}. Exactly 3 frames, exactly 11 spots per frame (index 0 is GK near y=90).`;
      const raw = await callGemini(sys, [{ text: `Create a football play for: ${prompt}` }]);
      if (raw) {
        try {
          const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
          const parsed = JSON.parse(cleaned);
          if (parsed && Array.isArray(parsed.frames) && parsed.frames.length >= 2) {
            parsed.id = `play-${Date.now()}`;
            return jsonResponse(200, { ok: true, mode: "gemini", play: parsed });
          }
        } catch {
          // fall through to fallback
        }
      }
      return jsonResponse(200, { ok: true, mode: "builtin", play: fallbackCustomPlay(prompt) });
    }

    // POST /ai
    if (method === "POST" && route === "/ai") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const message = String(data.message ?? "").trim().slice(0, 1200);
      const audioBase64 = typeof data.audioBase64 === "string" ? data.audioBase64.trim() : "";
      const audioMime = typeof data.audioMime === "string" ? data.audioMime.trim() : "audio/webm";
      if (!message && !audioBase64) {
        return jsonResponse(400, { error: "Type or speak a message first." });
      }

      const [pRes, bRes, psRes] = await Promise.all([
        rest<PlayerRow[]>("players?select=*"),
        rest<BoardStateRow[]>("board_state?select=payload_json&id=eq.1&limit=1"),
        rest<PracticeRow[]>("practice_sessions?select=id,title,session_date,focus&order=sort_order.asc"),
      ]);
      const players = (pRes.ok && pRes.data ? pRes.data : []).map(serializePlayer);
      const board: Record<string, unknown> = (bRes.ok && bRes.data && bRes.data[0] && bRes.data[0].payload_json)
        ? bRes.data[0].payload_json
        : {};
      const practiceSlides = psRes.ok && psRes.data ? psRes.data : [];
      const standingsText = buildStandingsSummary(board);
      const calendarText = buildCalendarSummary(board, practiceSlides);
      const todayIso = todayIsoUtc();

      // Quick Google Sheet sync command shortcut
      if (message && /\b(sync|refresh|pull|update)\b.*\b(sheet|google sheet|spreadsheet|roster)\b/i.test(message)) {
        const synced = await syncPlayersFromSheet(`${user.display_name} (via AI)`);
        return jsonResponse(200, {
          ok: true,
          mode: GEMINI_API_KEY ? "gemini" : "builtin",
          reply: `Synced Google Sheet! Matched ${synced.matched} players and updated ${synced.updated} records.`,
          actions: ["Google Sheet Sync"],
          refreshPlayers: true,
        });
      }

      const squadSummary = players.map((p) =>
        `${p.fullName} (${p.pos}${p.specificRole ? "/" + p.specificRole : ""}, ${p.availability}, PACE:${p.pace} SHO:${p.shooting} PAS:${p.passing} DRI:${p.dribbling} DEF:${p.defending} STA:${p.stamina}${p.notes ? ", note: " + p.notes : ""})`,
      ).join("\n");

      const systemPrompt = `You are Benzofury FC AI Tactical Coach inside the MSL 2027 Tactical Studio.
Today's date is ${todayIso}. Resolve relative dates like "today", "tomorrow", "next Friday", or "5 Jan" accurately to YYYY-MM-DD (prefer upcoming date if no year given).
Be concise, practical, and coach-friendly. You have calendar tools to list, add, edit/move, schedule MSL 2027 fixture dates, and request confirmation to delete calendar events or clear fixture dates.
ALWAYS call calendar_delete when asked to delete/remove a calendar event or fixture date so the user sees a Confirm Delete button.

CURRENT CALENDAR & SCHEDULE:
${calendarText}

CURRENT SQUAD (${players.length} players):
${squadSummary}

MSL 2027 TOURNAMENT STANDINGS & KNOCKOUT PATH:
${standingsText}

Coaches: Raunak Das (Goalkeeping), Auvik Das (Scouting), Tapobrata Roy (Attacking), Dhiman Dey (Tactical), Aftab Hussain (Defensive).`;

      if (GEMINI_API_KEY) {
        const parts: Array<Record<string, unknown>> = [];
        if (audioBase64) {
          parts.push({ inline_data: { mime_type: audioMime, data: audioBase64 } });
          parts.push({ text: message || "Listen to this voice message from the coach and execute any requested calendar or coaching action." });
        } else {
          parts.push({ text: message });
        }
        const toolRes = await callGeminiWithTools(systemPrompt, parts, board, user, practiceSlides);
        if (toolRes) {
          return jsonResponse(200, {
            ok: true,
            mode: "gemini",
            reply: toolRes.reply,
            actions: toolRes.actions,
            refreshBoard: toolRes.refreshBoard,
            pendingConfirmation: toolRes.pendingConfirmation,
          });
        }
      }

      // Smart built-in offline calendar + info fallback
      const low = message.toLowerCase();
      const isoMatch = message.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      const timeMatch = message.match(/\b(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{2}:\d{2})\b/i);
      const parsedTime = timeMatch ? normalizeTime24(timeMatch[1]) : "";
      const venueMatch = message.match(/\b(?:at|venue)\s+(?!\d)([^,.\n]+?)(?:\s+on\b|\s+at\s+\d|$)/i);
      const parsedVenue = venueMatch ? venueMatch[1].trim() : "";

      if (/\b(delete|remove|cancel|clear)\b/.test(low) && /\b(calendar|event|meeting|friendly|match|practice|schedule|fixture|date)\b/.test(low) || /\b(delete|remove)\b/.test(low)) {
        const cleaned = message.replace(/\b(please|can you|delete|remove|cancel|clear|from|the|calendar|schedule|date|for|event)\b/gi, " ").replace(/\s+/g, " ").trim();
        if (cleaned) {
          const out = await executeCalendarTool("calendar_delete", { targetTitle: cleaned }, board, user, practiceSlides);
          if (out.pendingConfirmation) {
            return jsonResponse(200, {
              ok: true,
              mode: "builtin",
              reply: `Please confirm: ${out.pendingConfirmation.label}?`,
              pendingConfirmation: out.pendingConfirmation,
            });
          }
        }
      }

      if (isoMatch && /\b(schedule|set date|move|reschedule)\b/.test(low)) {
        const fx = findMslFixture(message);
        if (fx) {
          const out = await executeCalendarTool("calendar_schedule_fixture", {
            fixtureId: fx.id, date: isoMatch[1], time: parsedTime, venue: parsedVenue,
          }, board, user, practiceSlides);
          return jsonResponse(200, {
            ok: true, mode: "builtin",
            reply: out.action ? `Done! ${out.action}.` : String(out.result.error ?? "Updated fixture."),
            actions: out.action ? [out.action] : [],
            refreshBoard: Boolean(out.refreshBoard),
          });
        }
      }

      if (isoMatch && /\b(add|schedule|create|book)\b/.test(low)) {
        const evType = /\b(practice|training|session|drill)\b/.test(low)
          ? "practice"
          : /\b(match|friendly|game|vs)\b/.test(low)
          ? "match"
          : "event";
        const title = message
          .replace(/\b(please|can you|add|schedule|create|book|a|an|on|to the calendar|calendar|for)\b/gi, " ")
          .replace(isoMatch[0], " ")
          .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80) || "Team Event";
        const out = await executeCalendarTool("calendar_add", {
          type: evType, title, date: isoMatch[1], time: parsedTime, venue: parsedVenue,
        }, board, user, practiceSlides);
        return jsonResponse(200, {
          ok: true, mode: "builtin",
          reply: out.action ? `Done! ${out.action}.` : String(out.result.error ?? "Could not add event."),
          actions: out.action ? [out.action] : [],
          refreshBoard: Boolean(out.refreshBoard),
        });
      }

      if (/\b(calendar|schedule|upcoming|next match|when is|when's)\b/.test(low)) {
        return jsonResponse(200, { ok: true, mode: "builtin", reply: `Current Calendar:\n${calendarText}`, actions: [] });
      }

      let reply = `Live MSL 2027 snapshot:\n${standingsText}\n\nTry: "What's on our calendar?", "Add Friendly vs Jager on 2027-01-12 at 16:30", "Schedule Benzo vs Monks on 2027-01-15", or "sync google sheet".`;
      if (low.includes("injur") || low.includes("doubt") || low.includes("avail")) {
        const unavailable = players.filter((p) => p.availability !== "FIT");
        reply = unavailable.length
          ? "Unavailable/Doubtful:\n" + unavailable.map((p) => `• ${p.fullName}: ${p.availability}`).join("\n")
          : "All 20 squad players are currently marked FIT!";
      } else if (low.includes("knockout") || low.includes("face") || low.includes("bracket") || low.includes("table")) {
        reply = `MSL 2027 Standings & Knockout Path:\n${standingsText}`;
      }
      return jsonResponse(200, { ok: true, mode: GEMINI_API_KEY ? "gemini" : "builtin", reply, actions: [] });
    }

    // POST /ai/confirm
    if (method === "POST" && route === "/ai/confirm") {
      const { data, error } = await readJsonBody(req);
      if (error || !data) return error!;
      const confirmId = String(data.confirmId ?? "").trim();
      const approve = Boolean(data.approve);
      if (!confirmId) return jsonResponse(400, { error: "Missing confirmation ID." });

      const item = await verifySignedConfirm(confirmId, user.id);
      if (!item) return jsonResponse(404, { ok: false, error: "Confirmation expired or invalid." });
      if (!approve) return jsonResponse(200, { ok: true, cancelled: true, reply: `Cancelled: ${item.label}.` });

      if (item.tool === "calendar_delete") {
        const bRes = await rest<BoardStateRow[]>("board_state?select=payload_json&id=eq.1&limit=1");
        const board: Record<string, unknown> = (bRes.ok && bRes.data && bRes.data[0] && bRes.data[0].payload_json)
          ? bRes.data[0].payload_json
          : {};
        const cal = ensureCalendar(board);
        let msg = "";
        if (item.args.kind === "custom") {
          cal.events = cal.events.filter((e) => e.id !== item.args.eventId);
          msg = `Deleted calendar event: ${item.args.title}`;
        } else if (item.args.kind === "fixture") {
          delete cal.fixtureSchedule[String(item.args.fixtureId)];
          msg = `Cleared fixture date: ${item.args.title}`;
        }
        await saveBoardStateByAi(board, user, msg);
        return jsonResponse(200, { ok: true, reply: `Done — ${msg}.`, actions: [msg], refreshBoard: true });
      }

      return jsonResponse(400, { ok: false, error: "Unsupported confirmation action." });
    }

    return jsonResponse(404, { error: "Not found." });
  } catch (err) {
    console.error("benzofury-api error:", err);
    return jsonResponse(500, { error: "Internal server error." });
  }
});
