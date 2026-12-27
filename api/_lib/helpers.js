import crypto from 'node:crypto';
import { getNextSeq, gridUploadBuffer } from './mongo.js';

export const SESSION_COOKIE_NAME = 'bf_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
export const PBKDF2_ITERATIONS = 100_000;
export const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB
export const GOOGLE_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1fI7XU-HJFhWLc6kZuFqGDuLxE0Wu_mXP_yKYgQMOpu8/export?format=csv';

export const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/;
export const PRACTICE_PHOTO_NAME_RE = /^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/;
export const PRACTICE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/is;
export const MAX_PRACTICE_PHOTOS = 20;
export const MAX_PRACTICE_PHOTO_BYTES = 6 * 1024 * 1024;
export const VALID_ARCHIVE_SEASONS = new Set(['2025', '2026']);
export const VALID_PRIMARY_POS = new Set(['GK', 'DEF', 'MID', 'FWD']);
export const VALID_FEET = new Set(['Right', 'Left', 'Both']);
export const VALID_AVAILABILITY = new Set(['FIT', 'INJURED', 'DOUBTFUL']);
export const VALID_SPECIFIC_ROLES = new Set([
  'GK', 'CB', 'LCB', 'RCB', 'LB', 'RB', 'LWB', 'RWB',
  'CDM', 'CM', 'LCM', 'RCM', 'CAM', 'LAM', 'RAM', 'LM', 'RM',
  'LW', 'RW', 'CF', 'ST',
]);
export const POS_ORDER = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

const SHEET_NAME_ALIASES = {
  'sujay das': 'sujoy',
  'sujoy das': 'sujoy',
  'md ashik akhtaar': 'ashik',
  'md ashik akhtar': 'ashik',
  'asifur rahaman': 'sub-6',
  'gaurav bhujal': 'sub-1',
  'kumarjeet mukherjee': 'sub-2',
  'rishav sha': 'sub-3',
  'rittik mandal': 'sub-4',
  'sourin bhunia': 'sub-5',
  'suman bera': 'sub-7',
  'sloke das': 'sub-8',
  'ritav maity': 'sub-9',
  'aryan das': 'aryan',
  aryan: 'aryan',
};

const SHEET_ROLE_MAP = {
  GK: 'GK', GOALKEEPER: 'GK',
  CB: 'CB', LCB: 'LCB', RCB: 'RCB', LB: 'LB', RB: 'RB', LWB: 'LWB', RWB: 'RWB',
  CDM: 'CDM', DM: 'CDM', CM: 'CM', LCM: 'LCM', RCM: 'RCM',
  CAM: 'CAM', AM: 'CAM', LAM: 'LAM', RAM: 'RAM', LM: 'LM', RM: 'RM',
  LW: 'LW', RW: 'RW', CF: 'CF', ST: 'ST', SS: 'CF',
};

// ---------------- JSON & Cookie Helpers ----------------
export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(body);
}

export function isSecureRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto === 'https') return true;
  if (proto === 'http') return false;
  return Boolean(process.env.VERCEL);
}

export function makeSessionCookie(req, token, remember) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  if (remember) parts.push(`Max-Age=${SESSION_MAX_AGE}`);
  return parts.join('; ');
}

export function clearSessionCookie(req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

export function parseSessionToken(req) {
  const cookieHeader = String(req.headers.cookie || '');
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === SESSION_COOKIE_NAME) {
      const val = part.slice(idx + 1).trim();
      return val || null;
    }
  }
  return null;
}

export async function readJsonBody(req, res) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    sendJson(res, 415, { error: 'Content-Type must be application/json.' });
    return null;
  }
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body) && !Array.isArray(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON payload.' });
      return null;
    }
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      sendJson(res, 400, { error: 'Request body size is invalid.' });
      return null;
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) {
    sendJson(res, 400, { error: 'Request body size is invalid.' });
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      sendJson(res, 400, { error: 'JSON payload must be an object.' });
      return null;
    }
    return parsed;
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON payload.' });
    return null;
  }
}

// ---------------- Crypto / Auth / HMAC ----------------
export function randomHex(byteLen = 5) {
  return crypto.randomBytes(byteLen).toString('hex');
}

export function generateToken(byteLen = 32) {
  return crypto.randomBytes(byteLen).toString('base64url');
}

export function hashPassword(password, saltHex) {
  const saltBuf = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const usedSalt = saltHex || saltBuf.toString('hex');
  const derived = crypto.pbkdf2Sync(String(password), saltBuf, PBKDF2_ITERATIONS, 32, 'sha256');
  return { saltHex: usedSalt, hashHex: derived.toString('hex') };
}

export function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function getSignSecret() {
  const explicit = (process.env.SIGN_SECRET || process.env.EXPORT_SIGN_SECRET || '').trim();
  if (explicit) return explicit;
  const seed = (process.env.MONGODB_URI || 'benzofury-default-dev-secret').trim();
  return crypto.createHash('sha256').update(`bf-hmac:${seed}`).digest('hex');
}

export function hmacSignHex(message) {
  return crypto.createHmac('sha256', getSignSecret()).update(String(message)).digest('hex');
}

export function createSignedConfirm(userId, tool, label, detail, args) {
  const payload = { userId, tool, label, args, exp: Date.now() + 10 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = hmacSignHex(encoded);
  return { id: `${encoded}.${sig}`, label, detail };
}

export function verifySignedConfirm(confirmId, userId) {
  const dot = confirmId.indexOf('.');
  if (dot <= 0) return null;
  const encoded = confirmId.slice(0, dot);
  const sig = confirmId.slice(dot + 1);
  const expected = hmacSignHex(encoded);
  if (!timingSafeEqualHex(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || parsed.userId !== userId || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return {
      tool: String(parsed.tool),
      label: String(parsed.label || ''),
      args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {},
    };
  } catch {
    return null;
  }
}

// ---------------- Serializers ----------------
export function serializeUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role === 'admin' ? 'admin' : 'viewer',
    createdAt: row.created_at,
  };
}

export function serializeMeta(row) {
  return {
    revision: Number(row?.revision ?? 0),
    updatedBy: row?.updated_by_name ?? null,
    updatedAt: row?.updated_at ?? null,
    lastAction: row?.last_action ?? null,
  };
}

export function serializeLogEntry(row) {
  return {
    id: Number(row.id),
    revision: Number(row.revision ?? 0),
    username: row.username,
    action: row.action,
    createdAt: row.created_at,
  };
}

export function serializePlayer(row) {
  return {
    id: row.id,
    name: row.short_name,
    fullName: row.full_name,
    pos: row.primary_pos,
    specificRole: row.specific_role,
    secondaryPos: row.secondary_pos,
    jerseyNumber: row.jersey_number ?? null,
    preferredFoot: row.preferred_foot,
    pace: Number(row.pace),
    shooting: Number(row.shooting),
    passing: Number(row.passing),
    dribbling: Number(row.dribbling),
    defending: Number(row.defending),
    stamina: Number(row.stamina),
    notes: row.notes ?? '',
    instagramUrl: row.instagram_url ?? '',
    contact: row.contact ?? '',
    availability: row.availability ?? 'FIT',
    sheetPositions: row.sheet_positions ?? '',
    updatedBy: row.updated_by ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

export function serializePracticeSession(row) {
  return {
    id: row.id,
    title: row.title,
    sessionDate: row.session_date ?? '',
    focus: row.focus ?? '',
    generalNotes: row.general_notes ?? '',
    playerNotes: Array.isArray(row.player_notes_json) ? row.player_notes_json : [],
    photos: Array.isArray(row.photos_json) ? row.photos_json : [],
    sortOrder: Number(row.sort_order ?? 0),
    createdBy: row.created_by ?? null,
    createdAt: row.created_at ?? null,
    updatedBy: row.updated_by ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

export function clampStat(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(99, Math.round(n)));
}

// ---------------- Auth DB Helpers ----------------
export async function createSession(db, userId, remember) {
  const token = generateToken(32);
  const ms = remember ? SESSION_MAX_AGE * 1000 : 24 * 60 * 60 * 1000;
  const expiresAtDate = new Date(Date.now() + ms);
  await db.collection('sessions').insertOne({
    token,
    user_id: userId,
    remember: Boolean(remember),
    expires_at: expiresAtDate.toISOString(),
    expiresAtDate,
  });
  return token;
}

export async function getAuthenticatedUser(db, req) {
  const token = parseSessionToken(req);
  if (!token) return null;
  const now = new Date();
  const sess = await db.collection('sessions').findOne({
    token,
    expiresAtDate: { $gt: now },
  });
  if (!sess) return null;
  const user = await db.collection('users').findOne(
    { id: sess.user_id },
    { projection: { _id: 0, password_salt: 0, password_hash: 0 } },
  );
  return user || null;
}

export async function getBoardMeta(db) {
  return db.collection('board_state').findOne(
    { id: 1 },
    { projection: { _id: 0, id: 1, revision: 1, updated_by_name: 1, updated_at: 1, last_action: 1 } },
  );
}

// Login-only edit_log (register / sign in / sign out)
export async function logAuthEvent(db, userId, username, action, createdAt) {
  const id = await getNextSeq(db, 'edit_log');
  await db.collection('edit_log').insertOne({
    id,
    revision: 0,
    user_id: userId,
    username,
    action: String(action || '').slice(0, 80),
    created_at: createdAt,
  });
  const stale = await db
    .collection('edit_log')
    .find({}, { projection: { _id: 1 } })
    .sort({ id: -1 })
    .skip(100)
    .limit(50)
    .toArray();
  if (stale.length > 0) {
    await db.collection('edit_log').deleteMany({ _id: { $in: stale.map((s) => s._id) } });
  }
}

// ---------------- Practice Photos (GridFS) ----------------
export function extractPracticePhotoName(url) {
  if (typeof url !== 'string') return null;
  for (const prefix of ['/api/practice-photos/', '/practice-photos/']) {
    if (url.startsWith(prefix)) {
      const fn = url.slice(prefix.length).split('?', 1)[0];
      return PRACTICE_PHOTO_NAME_RE.test(fn) ? fn : null;
    }
  }
  return null;
}

export function normalizePracticePlayerNotes(raw) {
  if (!Array.isArray(raw)) return [];
  const validTags = new Set(['', 'Great', 'Improved', 'Focus', 'Fitness', 'Injury']);
  const seen = new Set();
  const out = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const pid = String(item.playerId ?? '').trim().slice(0, 40);
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    const rawTag = String(item.tag ?? '').trim().slice(0, 24);
    out.push({
      playerId: pid,
      tag: validTags.has(rawTag) ? rawTag : '',
      note: String(item.note ?? '').trim().slice(0, 2000),
    });
  }
  return out;
}

export async function normalizePracticePhotos(rawPhotos, existingPhotos, actorName, nowIso) {
  const existingById = new Map();
  const oldFiles = new Set();
  for (const p of existingPhotos || []) {
    if (!p || typeof p !== 'object') continue;
    existingById.set(String(p.id ?? ''), p);
    const fn = extractPracticePhotoName(p.url);
    if (fn) oldFiles.add(fn);
  }

  const out = [];
  const keptFiles = new Set();
  if (Array.isArray(rawPhotos)) {
    for (const item of rawPhotos.slice(0, MAX_PRACTICE_PHOTOS)) {
      if (!item || typeof item !== 'object') continue;
      const pid = String(item.id ?? '').trim().slice(0, 40) || `ph-${randomHex(6)}`;
      const caption = String(item.caption ?? '').trim().slice(0, 200);
      const existingFn = extractPracticePhotoName(item.url);
      if (existingFn && oldFiles.has(existingFn)) {
        keptFiles.add(existingFn);
        const prev = existingById.get(pid) || {};
        out.push({
          id: pid,
          url: `/api/practice-photos/${existingFn}`,
          caption,
          uploadedBy: String(prev.uploadedBy ?? item.uploadedBy ?? actorName).slice(0, 48),
          uploadedAt: String(prev.uploadedAt ?? item.uploadedAt ?? nowIso).slice(0, 40),
        });
        continue;
      }

      const src = String(
        item.dataUrl ?? (typeof item.url === 'string' && item.url.startsWith('data:image/') ? item.url : ''),
      ).trim();
      const match = PRACTICE_DATA_URL_RE.exec(src);
      if (!match) continue;
      const extRaw = match[1].toLowerCase();
      const ext = extRaw === 'jpeg' || extRaw === 'jpg' ? 'jpg' : extRaw;
      const contentType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (!buf.length || buf.length > MAX_PRACTICE_PHOTO_BYTES) continue;
      const fname = `ps-${Math.floor(Date.now() / 1000)}-${randomHex(5)}.${ext}`;
      await gridUploadBuffer(fname, buf, contentType);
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

// ---------------- CSV / Google Sheet Sync ----------------
function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cur = '';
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
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else if (ch !== '\r') {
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
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? '').trim();
    });
    return obj;
  });
}

function sanitizeInstagramUrl(raw) {
  const url = String(raw ?? '').trim();
  if (!url) return '';
  return /^https:\/\/(www\.)?instagram\.com\/[^\s]+$/i.test(url) ? url.slice(0, 260) : '';
}

function parseSheetPositions(raw) {
  const tokens = raw.split(/[,;/]+/).map((t) => t.trim().toUpperCase()).filter(Boolean);
  const mapped = [];
  for (const tok of tokens) {
    const r = SHEET_ROLE_MAP[tok];
    if (r && !mapped.includes(r)) mapped.push(r);
  }
  if (mapped.length === 0) return { first: null, rest: [] };
  return { first: mapped[0], rest: mapped.slice(1) };
}

function roleToPrimaryPos(role, fallback) {
  const r = role.toUpperCase();
  if (r === 'GK') return 'GK';
  if (['CB', 'LCB', 'RCB', 'LB', 'RB', 'LWB', 'RWB'].includes(r)) return 'DEF';
  if (['ST', 'CF', 'LW', 'RW'].includes(r)) return 'FWD';
  if (['CDM', 'CM', 'LCM', 'RCM', 'CAM', 'LAM', 'RAM', 'LM', 'RM'].includes(r)) return 'MID';
  return fallback;
}

export async function syncPlayersFromSheet(db, actorName = 'Google Sheet Sync') {
  const resp = await fetch(GOOGLE_SHEET_CSV_URL, {
    headers: { 'User-Agent': 'BenzofuryTacticalStudio/1.0' },
  });
  if (!resp.ok) {
    throw new Error(`Google Sheet fetch failed (${resp.status})`);
  }
  const csvText = (await resp.text()).replace(/^\uFEFF/, '');
  const rows = parseCsvRows(csvText);

  const existingRows = await db.collection('players').find({}, { projection: { _id: 0 } }).toArray();
  const byId = new Map();
  const byName = new Map();
  for (const r of existingRows) {
    byId.set(r.id, r);
    byName.set(String(r.full_name || '').trim().toLowerCase(), r.id);
  }

  let matched = 0;
  let updated = 0;
  const nowIso = new Date().toISOString();

  for (const row of rows) {
    const sheetName = (row.Names ?? '').trim();
    if (!sheetName) continue;
    const norm = sheetName.toLowerCase();
    const pid = SHEET_NAME_ALIASES[norm] ?? byName.get(norm);
    if (!pid || !byId.has(pid)) continue;
    matched++;
    const ex = byId.get(pid);

    const igUrl = sanitizeInstagramUrl(row['Instagram Links'] ?? '');
    const contact = (row.Contact ?? '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 32);
    const availRaw = (row.Availability ?? '').trim().toUpperCase();
    const availability = VALID_AVAILABILITY.has(availRaw) ? availRaw : ex.availability ?? 'FIT';
    const rawPos = (row.Positions ?? '').trim().slice(0, 80);

    let specificRole = ex.specific_role;
    let secondaryPos = ex.secondary_pos;
    let primaryPos = ex.primary_pos;
    if (rawPos) {
      const parsed = parseSheetPositions(rawPos);
      if (parsed.first) {
        specificRole = parsed.first;
        secondaryPos = parsed.rest.join(', ');
        primaryPos = roleToPrimaryPos(parsed.first, primaryPos);
      }
    }
    const fullName = pid === 'aryan' && sheetName ? sheetName : ex.full_name;
    const changed =
      fullName !== ex.full_name ||
      primaryPos !== ex.primary_pos ||
      specificRole !== ex.specific_role ||
      secondaryPos !== ex.secondary_pos ||
      igUrl !== (ex.instagram_url ?? '') ||
      contact !== (ex.contact ?? '') ||
      availability !== (ex.availability ?? 'FIT') ||
      rawPos !== (ex.sheet_positions ?? '');

    if (changed) {
      await db.collection('players').updateOne(
        { id: pid },
        {
          $set: {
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
          },
        },
      );
      updated++;
    }
  }

  const fresh = await db.collection('players').find({}, { projection: { _id: 0 } }).toArray();
  fresh.sort(
    (a, b) =>
      (POS_ORDER[a.primary_pos] ?? 4) - (POS_ORDER[b.primary_pos] ?? 4) ||
      String(a.full_name || '').localeCompare(String(b.full_name || '')),
  );
  return { ok: true, matched, updated, syncedAt: nowIso, players: fresh.map(serializePlayer) };
}
