#!/usr/bin/env python3
"""
Local HTTP + SQLite backend for Benzofury FC Tactical Studio.
Provides salted PBKDF2 user registration/login, persistent sessions,
and shared tactical board state so each user picks up from the last stage.
"""

from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import hmac
import io
import json
import os
import queue
import re
import secrets
import sqlite3
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

import ai_coach

BASE_DIR = Path(__file__).resolve().parent
ai_coach.load_local_env(BASE_DIR)
DIST_DIR = BASE_DIR / "dist"
PUBLIC_DIR = BASE_DIR / "public"
INDEX_PATH = DIST_DIR / "index.html" if (DIST_DIR / "index.html").is_file() else BASE_DIR / "index.html"
LOGO_PATH = PUBLIC_DIR / "benzofury-logo.png" if (PUBLIC_DIR / "benzofury-logo.png").is_file() else BASE_DIR / "benzofury-logo.png"
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "tactical_studio.db"
PRACTICE_PHOTOS_DIR = DATA_DIR / "practice-photos"
PRACTICE_PHOTO_NAME_RE = re.compile(r"^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$")
PRACTICE_DATA_URL_RE = re.compile(r"^data:image/(jpeg|jpg|png|webp);base64,(.+)$", re.DOTALL | re.IGNORECASE)
MAX_PRACTICE_PHOTOS_PER_SLIDE = 20
MAX_PRACTICE_PHOTO_BYTES = 6 * 1024 * 1024  # 6 MB per image

SESSION_COOKIE_NAME = "bf_session"
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days
PBKDF2_ITERATIONS = 200_000
MAX_BODY_BYTES = 15 * 1024 * 1024  # 15 MB (allows multiple compressed archive/practice photos)

VALID_ARCHIVE_SEASONS = ("2025", "2026")
GOOGLE_SHEET_CSV_URL = (
    "https://docs.google.com/spreadsheets/d/1fI7XU-HJFhWLc6kZuFqGDuLxE0Wu_mXP_yKYgQMOpu8/export?format=csv"
)
SHEET_SYNC_INTERVAL_SEC = 60
VALID_AVAILABILITY = ("FIT", "INJURED", "DOUBTFUL")
SHEET_NAME_ALIASES = {
    "sujay das": "sujoy",
    "sujoy das": "sujoy",
    "md ashik akhtaar": "ashik",
    "md ashik akhtar": "ashik",
    "aryan das": "aryan",
    "aryan": "aryan",
    "shovnil biswas": "souvnil",
    "souvnil biswas": "souvnil",
}
SHEET_ROLE_MAP = {
    "GK": "GK",
    "CB": "CB",
    "LCB": "LCB",
    "RCB": "RCB",
    "LB": "LB",
    "RB": "RB",
    "LWB": "LWB",
    "RWB": "RWB",
    "DM": "CDM",
    "CDM": "CDM",
    "CM": "CM",
    "LCM": "LCM",
    "RCM": "RCM",
    "AM": "CAM",
    "CAM": "CAM",
    "LAM": "LAM",
    "RAM": "RAM",
    "LM": "LM",
    "RM": "RM",
    "LW": "LW",
    "RW": "RW",
    "CF": "CF",
    "ST": "ST",
}

USERNAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$")
DB_LOCK = threading.Lock()

# ---------------- Real-Time SSE Event Broker ----------------
_SSE_LOCK = threading.Lock()
_SSE_CLIENTS: set[queue.Queue] = set()


def broadcast_event(event_type: str, payload: dict) -> None:
    """Push a real-time Server-Sent Event to all connected browser tabs immediately."""
    message = f"event: {event_type}\ndata: {json.dumps(payload, separators=(',', ':'))}\n\n"
    with _SSE_LOCK:
        dead: list[queue.Queue] = []
        for q in _SSE_CLIENTS:
            try:
                q.put_nowait(message)
            except queue.Full:
                dead.append(q)
        for q in dead:
            _SSE_CLIENTS.discard(q)


def log_auth_event(conn: sqlite3.Connection, user_id: int | None, username: str, action: str, now_iso: str) -> None:
    """Record ONLY auth events (register / sign in / sign out) in edit_log."""
    conn.execute(
        "INSERT INTO edit_log (revision, user_id, username, action, created_at) VALUES (?, ?, ?, ?, ?)",
        (0, user_id, username, action[:80], now_iso),
    )
    conn.execute(
        "DELETE FROM edit_log WHERE id NOT IN (SELECT id FROM edit_log ORDER BY id DESC LIMIT 100)"
    )

VALID_PRIMARY_POS = ("GK", "DEF", "MID", "FWD")
VALID_FEET = ("Right", "Left", "Both")
VALID_SPECIFIC_ROLES = (
    "GK", "CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB",
    "CDM", "CM", "LCM", "RCM", "CAM", "LAM", "RAM", "LM", "RM",
    "LW", "RW", "CF", "ST",
)

# Official Benzofury FC squad seeded once into SQLite via INSERT OR IGNORE.
DEFAULT_PLAYERS = [
    ("gurpreet",  "Gurpreet",  "Gurpreet Singh Saini", "GK",  "GK",  ""),
    ("sub-2",     "Kumarjeet", "Kumarjeet Mukherjee",  "GK",  "GK",  ""),
    ("ayush",     "Ayush",     "Ayush Saha Roy",       "DEF", "LCB", "LB"),
    ("argha",     "Argha",     "Argha Gupta",          "DEF", "CB",  "LCB, RCB"),
    ("ashik",     "Ashik",     "Md Ashik Akhtar",      "DEF", "RCB", "RB"),
    ("sub-1",     "Gaurav",    "Gaurav Bhujal",        "DEF", "CB",  "LB, RB"),
    ("sub-3",     "Rishav",    "Rishav Sha",           "DEF", "CB",  ""),
    ("sub-9",     "Ritav",     "Ritav Maity",          "DEF", "LB",  "CB, RB"),
    ("diptiman",  "Diptiman",  "Diptiman Mondal",      "MID", "CDM", "CM"),
    ("tomojit",   "Tomojit",   "Tomojit Karar",        "MID", "CDM", "CM"),
    ("sujoy",     "Sujoy",     "Sujoy Das",            "MID", "LM",  "LWB, LW"),
    ("souvnil",   "Souvnil",   "Souvnil Biswas",       "MID", "CM",  "CAM"),
    ("aryan",     "Aryan",     "Aryan Das",            "MID", "RM",  "RWB, RW"),
    ("jishnu",    "Jishnu",    "Jishnu Mondal",        "MID", "CAM", "CM, CF"),
    ("sub-8",     "Sloke",     "Sloke Das",            "MID", "CM",  "CDM"),
    ("kundan",    "Kundan",    "Kundan Kumar Mahato",  "FWD", "ST",  "CF"),
    ("sub-4",     "Rittik",    "Rittik Mandal",        "FWD", "ST",  "LW, RW"),
    ("sub-5",     "Sourin",    "Sourin Bhunia",        "FWD", "ST",  "CF"),
    ("sub-7",     "Suman",     "Suman Bera",           "FWD", "RW",  "ST"),
    ("sub-6",     "Asifur",    "Asifur Rahaman",       "FWD", "LW",  "ST"),
]

DEFAULT_COACHES = [
    ("coach-raunak",    "Raunak Das",     "Goalkeeping Coach", ""),
    ("coach-auvik",     "Auvik Das",      "Scouting Coach",    ""),
    ("coach-tapobrata", "Tapobrata Roy",  "Attacking Coach",   ""),
    ("coach-dhiman",    "Dhiman Dey",     "Tactical Coach",    ""),
    ("coach-aftab",     "Aftab Hussain",  "Defensive Coach",   ""),
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def get_conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def init_db() -> None:
    with DB_LOCK:
        conn = get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    display_name TEXT NOT NULL,
                    password_salt TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'viewer'
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    remember INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    expires_at TEXT,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS board_state (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    payload_json TEXT,
                    revision INTEGER NOT NULL DEFAULT 0,
                    updated_by_user_id INTEGER,
                    updated_by_name TEXT,
                    updated_at TEXT,
                    last_action TEXT,
                    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS edit_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    revision INTEGER NOT NULL,
                    user_id INTEGER,
                    username TEXT NOT NULL,
                    action TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS players (
                    id TEXT PRIMARY KEY,
                    short_name TEXT NOT NULL,
                    full_name TEXT NOT NULL,
                    primary_pos TEXT NOT NULL,
                    specific_role TEXT NOT NULL DEFAULT '',
                    secondary_pos TEXT NOT NULL DEFAULT '',
                    jersey_number INTEGER,
                    preferred_foot TEXT NOT NULL DEFAULT 'Right',
                    pace INTEGER NOT NULL DEFAULT 70,
                    shooting INTEGER NOT NULL DEFAULT 65,
                    passing INTEGER NOT NULL DEFAULT 70,
                    dribbling INTEGER NOT NULL DEFAULT 70,
                    defending INTEGER NOT NULL DEFAULT 65,
                    stamina INTEGER NOT NULL DEFAULT 75,
                    notes TEXT NOT NULL DEFAULT '',
                    updated_by TEXT,
                    updated_at TEXT
                );

                CREATE TABLE IF NOT EXISTS season_archive (
                    season TEXT PRIMARY KEY,
                    payload_json TEXT NOT NULL,
                    updated_by TEXT,
                    updated_at TEXT
                );

                CREATE TABLE IF NOT EXISTS coaches (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'Coach',
                    notes TEXT NOT NULL DEFAULT '',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    updated_by TEXT,
                    updated_at TEXT
                );

                CREATE TABLE IF NOT EXISTS practice_sessions (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    session_date TEXT NOT NULL DEFAULT '',
                    focus TEXT NOT NULL DEFAULT '',
                    general_notes TEXT NOT NULL DEFAULT '',
                    player_notes_json TEXT NOT NULL DEFAULT '[]',
                    photos_json TEXT NOT NULL DEFAULT '[]',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_by TEXT,
                    created_at TEXT,
                    updated_by TEXT,
                    updated_at TEXT
                );

                INSERT OR IGNORE INTO board_state (id, payload_json, revision)
                VALUES (1, NULL, 0);
                """
            )
            for idx, (cid, cname, crole, cnotes) in enumerate(DEFAULT_COACHES):
                conn.execute(
                    """
                    INSERT OR IGNORE INTO coaches (id, name, role, notes, sort_order)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (cid, cname, crole, cnotes, idx),
                )
            empty_archive = json.dumps(
                {"summary": "", "photos": [], "matches": [], "players": []},
                separators=(",", ":"),
            )
            for yr in VALID_ARCHIVE_SEASONS:
                conn.execute(
                    "INSERT OR IGNORE INTO season_archive (season, payload_json) VALUES (?, ?)",
                    (yr, empty_archive),
                )
            # Migrate existing DBs that predate last_action column.
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(board_state)").fetchall()}
            if "last_action" not in cols:
                conn.execute("ALTER TABLE board_state ADD COLUMN last_action TEXT")
            # Migrate players table for Google Sheet sync columns.
            pcols = {r["name"] for r in conn.execute("PRAGMA table_info(players)").fetchall()}
            for col_name, col_def in (
                ("instagram_url", "TEXT NOT NULL DEFAULT ''"),
                ("contact", "TEXT NOT NULL DEFAULT ''"),
                ("availability", "TEXT NOT NULL DEFAULT 'FIT'"),
                ("sheet_positions", "TEXT NOT NULL DEFAULT ''"),
            ):
                if col_name not in pcols:
                    conn.execute(f"ALTER TABLE players ADD COLUMN {col_name} {col_def}")
            # Seed official squad profiles without overwriting user edits.
            for pid, short_name, full_name, primary_pos, specific_role, secondary_pos in DEFAULT_PLAYERS:
                if primary_pos == "GK":
                    stats = (55, 35, 62, 50, 72, 68)
                elif primary_pos == "DEF":
                    stats = (68, 48, 66, 60, 78, 76)
                elif primary_pos == "FWD":
                    stats = (78, 78, 68, 75, 45, 74)
                else:
                    stats = (72, 66, 76, 74, 65, 78)
                conn.execute(
                    """
                    INSERT OR IGNORE INTO players (
                        id, short_name, full_name, primary_pos, specific_role, secondary_pos,
                        pace, shooting, passing, dribbling, defending, stamina
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (pid, short_name, full_name, primary_pos, specific_role, secondary_pos, *stats),
                )
            user_cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "role" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'viewer'")
            if "email" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN email TEXT")
            if "google_sub" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN google_sub TEXT")
            admin_cnt = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0]
            if admin_cnt == 0:
                first_u = conn.execute("SELECT id FROM users ORDER BY id ASC LIMIT 1").fetchone()
                if first_u:
                    conn.execute("UPDATE users SET role = 'admin' WHERE id = ?", (first_u["id"],))
            conn.commit()
        finally:
            conn.close()


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    if salt_hex is None:
        salt_hex = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        PBKDF2_ITERATIONS,
    ).hex()
    return salt_hex, digest


def verify_password(password: str, salt_hex: str, expected_hash: str) -> bool:
    _, candidate = hash_password(password, salt_hex)
    return hmac.compare_digest(candidate, expected_hash)


def clean_expired_sessions(conn: sqlite3.Connection) -> None:
    now_iso = utc_now_iso()
    conn.execute(
        "DELETE FROM sessions WHERE expires_at IS NOT NULL AND expires_at <= ?",
        (now_iso,),
    )


def create_session(conn: sqlite3.Connection, user_id: int, remember: bool) -> str:
    clean_expired_sessions(conn)
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    expires_at = (
        (now + timedelta(seconds=SESSION_MAX_AGE)).isoformat()
        if remember
        else (now + timedelta(hours=24)).isoformat()
    )
    conn.execute(
        "INSERT INTO sessions (token, user_id, remember, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
        (token, user_id, 1 if remember else 0, now.isoformat(), expires_at),
    )
    return token


def serialize_user(row: sqlite3.Row) -> dict:
    keys = row.keys()
    role = row["role"] if "role" in keys and row["role"] == "admin" else "viewer"
    return {
        "id": row["id"],
        "username": row["username"],
        "displayName": row["display_name"],
        "role": role,
        "createdAt": row["created_at"],
    }


def serialize_meta(row: sqlite3.Row) -> dict:
    keys = row.keys()
    return {
        "revision": int(row["revision"] or 0),
        "updatedBy": row["updated_by_name"],
        "updatedAt": row["updated_at"],
        "lastAction": row["last_action"] if "last_action" in keys else None,
    }


def serialize_log_entry(row: sqlite3.Row) -> dict:
    return {
        "id": int(row["id"]),
        "revision": int(row["revision"]),
        "username": row["username"],
        "action": row["action"],
        "createdAt": row["created_at"],
    }


def serialize_player(row: sqlite3.Row) -> dict:
    keys = row.keys()
    return {
        "id": row["id"],
        "name": row["short_name"],
        "fullName": row["full_name"],
        "pos": row["primary_pos"],
        "specificRole": row["specific_role"],
        "secondaryPos": row["secondary_pos"],
        "jerseyNumber": row["jersey_number"],
        "preferredFoot": row["preferred_foot"],
        "pace": int(row["pace"]),
        "shooting": int(row["shooting"]),
        "passing": int(row["passing"]),
        "dribbling": int(row["dribbling"]),
        "defending": int(row["defending"]),
        "stamina": int(row["stamina"]),
        "notes": row["notes"],
        "instagramUrl": row["instagram_url"] if "instagram_url" in keys else "",
        "contact": row["contact"] if "contact" in keys else "",
        "availability": row["availability"] if "availability" in keys else "FIT",
        "sheetPositions": row["sheet_positions"] if "sheet_positions" in keys else "",
        "updatedBy": row["updated_by"],
        "updatedAt": row["updated_at"],
    }


def sanitize_instagram_url(raw: str) -> str:
    url = str(raw or "").strip()
    if not url:
        return ""
    if re.match(r"^https://(www\.)?instagram\.com/[^\s]+$", url, re.IGNORECASE):
        return url[:260]
    return ""


def parse_sheet_positions(raw_pos: str) -> tuple[str | None, list[str]]:
    tokens = [t.strip().upper() for t in re.split(r"[,;/]+", raw_pos or "") if t.strip()]
    mapped = []
    for tok in tokens:
        r = SHEET_ROLE_MAP.get(tok)
        if r and r not in mapped:
            mapped.append(r)
    if not mapped:
        return None, []
    return mapped[0], mapped[1:]


def role_to_primary_pos(role: str, fallback: str) -> str:
    r = (role or "").upper()
    if r == "GK":
        return "GK"
    if r in ("CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB"):
        return "DEF"
    if r in ("ST", "CF", "LW", "RW"):
        return "FWD"
    if r in ("CDM", "CM", "LCM", "RCM", "CAM", "LAM", "RAM", "LM", "RM"):
        return "MID"
    return fallback


def sync_players_from_sheet(actor_name: str = "Google Sheet Sync") -> dict:
    req = urllib.request.Request(
        GOOGLE_SHEET_CSV_URL,
        headers={"User-Agent": "BenzofuryTacticalStudio/1.0"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        csv_text = resp.read().decode("utf-8-sig")

    reader = csv.DictReader(io.StringIO(csv_text))
    rows = list(reader)
    now_iso = utc_now_iso()
    updated_count = 0
    matched_count = 0

    with DB_LOCK:
        conn = get_conn()
        try:
            existing_rows = conn.execute("SELECT * FROM players").fetchall()
            by_id = {r["id"]: r for r in existing_rows}
            by_name = {r["full_name"].strip().lower(): r["id"] for r in existing_rows}

            for row in rows:
                sheet_name = str(row.get("Names", "")).strip()
                if not sheet_name:
                    continue
                norm = sheet_name.lower()
                pid = SHEET_NAME_ALIASES.get(norm) or by_name.get(norm)
                if not pid or pid not in by_id:
                    continue
                matched_count += 1
                existing = by_id[pid]

                ig_url = sanitize_instagram_url(row.get("Instagram Links", ""))
                contact = re.sub(r"[^\d+\-\s()]", "", str(row.get("Contact", "")).strip())[:32]
                avail_raw = str(row.get("Availability", "")).strip().upper()
                availability = avail_raw if avail_raw in VALID_AVAILABILITY else (existing["availability"] or "FIT")
                raw_positions = str(row.get("Positions", "")).strip()[:80]

                specific_role = existing["specific_role"]
                secondary_pos = existing["secondary_pos"]
                primary_pos = existing["primary_pos"]
                if raw_positions:
                    first_role, rest_roles = parse_sheet_positions(raw_positions)
                    if first_role:
                        specific_role = first_role
                        secondary_pos = ", ".join(rest_roles)
                        primary_pos = role_to_primary_pos(first_role, primary_pos)

                # Keep Aryan's newly provided surname ("Aryan Das") synced cleanly!
                full_name = existing["full_name"]
                if pid == "aryan" and sheet_name:
                    full_name = sheet_name

                changed = (
                    full_name != existing["full_name"]
                    or primary_pos != existing["primary_pos"]
                    or specific_role != existing["specific_role"]
                    or secondary_pos != existing["secondary_pos"]
                    or ig_url != (existing["instagram_url"] or "")
                    or contact != (existing["contact"] or "")
                    or availability != (existing["availability"] or "FIT")
                    or raw_positions != (existing["sheet_positions"] or "")
                )
                if changed:
                    conn.execute(
                        """
                        UPDATE players
                        SET full_name = ?,
                            primary_pos = ?,
                            specific_role = ?,
                            secondary_pos = ?,
                            instagram_url = ?,
                            contact = ?,
                            availability = ?,
                            sheet_positions = ?,
                            updated_by = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            full_name, primary_pos, specific_role, secondary_pos,
                            ig_url, contact, availability, raw_positions,
                            actor_name, now_iso, pid,
                        ),
                    )
                    updated_count += 1

            conn.commit()
        finally:
            conn.close()

    if updated_count > 0:
        broadcast_event("players", {"by": actor_name, "updated": updated_count})

    return {"matched": matched_count, "updated": updated_count, "syncedAt": now_iso}


def start_sheet_sync_loop() -> None:
    def _worker() -> None:
        while True:
            try:
                res = sync_players_from_sheet("Google Sheet Sync")
                if res["updated"] > 0:
                    print(f"[Sheet Sync] Updated {res['updated']} player(s) from Google Sheet", flush=True)
            except Exception as exc:
                print(f"[Sheet Sync] Skipped: {exc}", flush=True)
            time.sleep(SHEET_SYNC_INTERVAL_SEC)

    t = threading.Thread(target=_worker, name="google-sheet-sync", daemon=True)
    t.start()


def serialize_coach(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "role": row["role"],
        "notes": row["notes"],
        "sortOrder": int(row["sort_order"] or 0),
        "updatedBy": row["updated_by"],
        "updatedAt": row["updated_at"],
    }


def serialize_practice_session(row: sqlite3.Row) -> dict:
    try:
        player_notes = json.loads(row["player_notes_json"]) if row["player_notes_json"] else []
        if not isinstance(player_notes, list):
            player_notes = []
    except Exception:
        player_notes = []
    try:
        photos = json.loads(row["photos_json"]) if row["photos_json"] else []
        if not isinstance(photos, list):
            photos = []
    except Exception:
        photos = []
    return {
        "id": row["id"],
        "title": row["title"],
        "sessionDate": row["session_date"] or "",
        "focus": row["focus"] or "",
        "generalNotes": row["general_notes"] or "",
        "playerNotes": player_notes,
        "photos": photos,
        "sortOrder": int(row["sort_order"] or 0),
        "createdBy": row["created_by"],
        "createdAt": row["created_at"],
        "updatedBy": row["updated_by"],
        "updatedAt": row["updated_at"],
    }


def _practice_photo_filename_from_url(url: str) -> str | None:
    if not isinstance(url, str):
        return None
    for prefix in ("/api/practice-photos/", "/practice-photos/"):
        if url.startswith(prefix):
            fname = url[len(prefix):].split("?", 1)[0]
            if PRACTICE_PHOTO_NAME_RE.match(fname):
                return fname
    return None


def _normalize_practice_player_notes(raw_notes: object) -> list[dict]:
    if not isinstance(raw_notes, list):
        return []
    out: list[dict] = []
    seen: set[str] = set()
    valid_tags = {"", "Great", "Improved", "Focus", "Fitness", "Injury"}
    for item in raw_notes[:40]:
        if not isinstance(item, dict):
            continue
        pid = str(item.get("playerId", "")).strip()[:40]
        if not pid or pid in seen:
            continue
        note = str(item.get("note", "")).strip()[:2000]
        tag = str(item.get("tag", "")).strip()[:24]
        if tag not in valid_tags:
            tag = ""
        seen.add(pid)
        out.append({"playerId": pid, "tag": tag, "note": note})
    return out


def _normalize_practice_photos(
    raw_photos: object,
    existing_photos: list[dict],
    actor_name: str,
    now_iso: str,
) -> tuple[list[dict], list[str]]:
    """Save new base64 images to disk in data/practice-photos/ and return (photos, removed_filenames)."""
    PRACTICE_PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    existing_by_id = {str(p.get("id", "")): p for p in existing_photos if isinstance(p, dict)}
    old_files = {
        fn for fn in (_practice_photo_filename_from_url(str(p.get("url", ""))) for p in existing_photos) if fn
    }

    out: list[dict] = []
    kept_files: set[str] = set()
    if isinstance(raw_photos, list):
        for item in raw_photos[:MAX_PRACTICE_PHOTOS_PER_SLIDE]:
            if not isinstance(item, dict):
                continue
            caption = str(item.get("caption", "")).strip()[:200]
            pid = str(item.get("id", "")).strip()[:40] or f"ph-{secrets.token_hex(6)}"
            url = str(item.get("url", "")).strip()
            data_url = str(item.get("dataUrl", "")).strip()

            existing_match = _practice_photo_filename_from_url(url)
            if existing_match and (PRACTICE_PHOTOS_DIR / existing_match).is_file():
                kept_files.add(existing_match)
                prev = existing_by_id.get(pid, {})
                out.append({
                    "id": pid,
                    "url": f"/api/practice-photos/{existing_match}",
                    "caption": caption,
                    "uploadedBy": str(prev.get("uploadedBy") or item.get("uploadedBy") or actor_name)[:48],
                    "uploadedAt": str(prev.get("uploadedAt") or item.get("uploadedAt") or now_iso)[:40],
                })
                continue

            src_data = data_url or (url if url.startswith("data:image/") else "")
            m = PRACTICE_DATA_URL_RE.match(src_data)
            if not m:
                continue
            ext_raw = m.group(1).lower()
            ext = "jpg" if ext_raw in ("jpeg", "jpg") else ext_raw
            try:
                raw_bytes = base64.b64decode(m.group(2), validate=False)
            except Exception:
                continue
            if not raw_bytes or len(raw_bytes) > MAX_PRACTICE_PHOTO_BYTES:
                continue
            fname = f"ps-{int(time.time())}-{secrets.token_hex(5)}.{ext}"
            (PRACTICE_PHOTOS_DIR / fname).write_bytes(raw_bytes)
            kept_files.add(fname)
            out.append({
                "id": pid,
                "url": f"/api/practice-photos/{fname}",
                "caption": caption,
                "uploadedBy": actor_name[:48],
                "uploadedAt": now_iso,
            })

    removed_files = sorted(old_files - kept_files)
    return out, removed_files


def _cleanup_practice_photo_files(filenames: list[str]) -> None:
    for fname in filenames:
        if not PRACTICE_PHOTO_NAME_RE.match(fname):
            continue
        p = PRACTICE_PHOTOS_DIR / fname
        try:
            if p.is_file():
                p.unlink()
        except OSError:
            pass


def clamp_stat(value, default: int = 70) -> int:
    try:
        num = int(value)
    except (TypeError, ValueError):
        return default
    return max(1, min(99, num))


class TacticalStudioHandler(BaseHTTPRequestHandler):
    server_version = "BenzofuryTacticalStudio/1.0"

    def log_message(self, format: str, *args) -> None:
        # Keep logs concise and avoid leaking query/header secrets.
        super().log_message(format, *args)

    def send_json(
        self,
        status: int,
        payload: dict,
        extra_headers: list[tuple[str, str]] | None = None,
    ) -> None:
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def make_session_cookie(self, token: str, remember: bool) -> str:
        parts = [
            f"{SESSION_COOKIE_NAME}={token}",
            "HttpOnly",
            "SameSite=Lax",
            "Path=/",
        ]
        if remember:
            parts.append(f"Max-Age={SESSION_MAX_AGE}")
        return "; ".join(parts)

    def clear_session_cookie(self) -> str:
        return f"{SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"

    def get_session_token(self) -> str | None:
        raw_cookie = self.headers.get("Cookie")
        if not raw_cookie:
            return None
        cookie = SimpleCookie()
        try:
            cookie.load(raw_cookie)
        except Exception:
            return None
        morsel = cookie.get(SESSION_COOKIE_NAME)
        return morsel.value if morsel and morsel.value else None

    def get_authenticated_user(self, conn: sqlite3.Connection) -> sqlite3.Row | None:
        token = self.get_session_token()
        if not token:
            return None
        clean_expired_sessions(conn)
        return conn.execute(
            """
            SELECT u.id, u.username, u.display_name, u.role, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()

    def read_json_body(self) -> tuple[dict | None, tuple[int, str] | None]:
        content_type = self.headers.get("Content-Type", "")
        if "application/json" not in content_type.lower():
            return None, (HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Content-Type must be application/json.")
        origin = self.headers.get("Origin")
        host = self.headers.get("Host")
        if origin and host:
            parsed_origin = urlparse(origin)
            if parsed_origin.netloc and parsed_origin.netloc != host:
                return None, (HTTPStatus.FORBIDDEN, "Cross-origin request rejected.")
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None, (HTTPStatus.BAD_REQUEST, "Invalid Content-Length.")
        if length <= 0 or length > MAX_BODY_BYTES:
            return None, (HTTPStatus.BAD_REQUEST, "Request body size is invalid.")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            return None, (HTTPStatus.BAD_REQUEST, "Invalid JSON payload.")
        if not isinstance(data, dict):
            return None, (HTTPStatus.BAD_REQUEST, "JSON payload must be an object.")
        return data, None

    def do_GET(self) -> None:
        path = urlparse(self.path).path

        if path in ("/benzofury-logo.png", "/favicon.ico"):
            logo_file = (DIST_DIR / "benzofury-logo.png") if (DIST_DIR / "benzofury-logo.png").is_file() else LOGO_PATH
            if not logo_file.is_file():
                self.send_response(HTTPStatus.NO_CONTENT)
                self.end_headers()
                return
            body = logo_file.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path.startswith("/assets/"):
            rel = path[len("/assets/"):]
            if ".." in rel or "/" in rel or "\\" in rel or not re.match(r"^[a-zA-Z0-9._-]+$", rel):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid asset path."})
                return
            asset_path = DIST_DIR / "assets" / rel
            if not asset_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Asset not found."})
                return
            ext = asset_path.suffix.lower()
            ctype = (
                "application/javascript; charset=utf-8" if ext == ".js"
                else "text/css; charset=utf-8" if ext == ".css"
                else "image/svg+xml" if ext == ".svg"
                else "image/png" if ext == ".png"
                else "image/jpeg" if ext in (".jpg", ".jpeg")
                else "application/octet-stream"
            )
            body = asset_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path in ("/splash.mp4", "/splash-mobile.mp4"):
            rel_name = path.lstrip("/")
            splash_path = (DIST_DIR / rel_name) if (DIST_DIR / rel_name).is_file() else (PUBLIC_DIR / rel_name)
            if not splash_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Splash video not found."})
                return
            file_size = splash_path.stat().st_size
            range_hdr = self.headers.get("Range")
            if range_hdr and range_hdr.startswith("bytes="):
                try:
                    spec = range_hdr[len("bytes="):].split(",")[0].strip()
                    start_s, end_s = spec.split("-", 1)
                    start = int(start_s) if start_s else 0
                    end = int(end_s) if end_s else file_size - 1
                    start = max(0, min(start, file_size - 1))
                    end = max(start, min(end, file_size - 1))
                    length = end - start + 1
                    with splash_path.open("rb") as f:
                        f.seek(start)
                        chunk = f.read(length)
                    self.send_response(HTTPStatus.PARTIAL_CONTENT)
                    self.send_header("Content-Type", "video/mp4")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                    self.send_header("Content-Length", str(len(chunk)))
                    self.send_header("Cache-Control", "public, max-age=86400")
                    self.send_header("X-Content-Type-Options", "nosniff")
                    self.end_headers()
                    self.wfile.write(chunk)
                    return
                except (ValueError, OSError):
                    pass
            body = splash_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path.startswith("/api/practice-photos/") or path.startswith("/practice-photos/"):
            fname = path.split("practice-photos/", 1)[1]
            if not PRACTICE_PHOTO_NAME_RE.match(fname):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid photo filename."})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                finally:
                    conn.close()
            photo_path = PRACTICE_PHOTOS_DIR / fname
            if not photo_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Photo not found."})
                return
            ext = photo_path.suffix.lower()
            ctype = "image/jpeg" if ext in (".jpg", ".jpeg") else ("image/webp" if ext == ".webp" else "image/png")
            body = photo_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "private, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path.startswith("/players-photos/") or path.startswith("/managers-photos/"):
            folder = "managers-photos" if path.startswith("/managers-photos/") else "players-photos"
            fname = path[len(f"/{folder}/"):]
            if not re.match(r"^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$", fname):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid photo filename."})
                return
            photo_path = (DIST_DIR / folder / fname) if (DIST_DIR / folder / fname).is_file() else (PUBLIC_DIR / folder / fname)
            if not photo_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Photo not found."})
                return
            ext = photo_path.suffix.lower()
            ctype = "image/jpeg" if ext in (".jpg", ".jpeg") else ("image/webp" if ext == ".webp" else "image/png")
            body = photo_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/manifest.webmanifest":
            manifest_path = (DIST_DIR / "manifest.webmanifest") if (DIST_DIR / "manifest.webmanifest").is_file() else (PUBLIC_DIR / "manifest.webmanifest")
            if not manifest_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})
                return
            body = manifest_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/manifest+json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/sw.js":
            sw_path = (DIST_DIR / "sw.js") if (DIST_DIR / "sw.js").is_file() else (PUBLIC_DIR / "sw.js")
            if not sw_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})
                return
            body = sw_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Service-Worker-Allowed", "/")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path in (
            "/icons/icon-192.png",
            "/icons/icon-512.png",
            "/icons/icon-maskable-512.png",
            "/icons/apple-touch-icon.png",
        ):
            rel_icon = path.lstrip("/")
            icon_path = (DIST_DIR / rel_icon) if (DIST_DIR / rel_icon).is_file() else (PUBLIC_DIR / rel_icon)
            if not icon_path.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})
                return
            body = icon_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path in ("/", "/index.html"):
            index_file = (DIST_DIR / "index.html") if (DIST_DIR / "index.html").is_file() else INDEX_PATH
            if not index_file.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "index.html not found."})
                return
            body = index_file.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/api/auth/status":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
                    user = self.get_authenticated_user(conn)
                    meta_row = conn.execute(
                        "SELECT revision, updated_by_name, updated_at, last_action FROM board_state WHERE id = 1"
                    ).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(
                HTTPStatus.OK,
                {
                    "hasUsers": user_count > 0,
                    "userCount": int(user_count),
                    "googleClientId": os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
                    "user": serialize_user(user) if user else None,
                    "meta": serialize_meta(meta_row) if user and meta_row else None,
                },
            )
            return

        if path == "/api/state":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    row = conn.execute(
                        "SELECT payload_json, revision, updated_by_name, updated_at, last_action FROM board_state WHERE id = 1"
                    ).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            board = None
            if row and row["payload_json"]:
                try:
                    board = json.loads(row["payload_json"])
                except Exception:
                    board = None
            self.send_json(
                HTTPStatus.OK,
                {
                    "state": board,
                    "meta": serialize_meta(row),
                },
            )
            return

        if path == "/api/state/meta":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    row = conn.execute(
                        "SELECT revision, updated_by_name, updated_at, last_action FROM board_state WHERE id = 1"
                    ).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, {"meta": serialize_meta(row)})
            return

        if path == "/api/users":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    rows = conn.execute(
                        "SELECT id, username, display_name, role, created_at FROM users ORDER BY id ASC"
                    ).fetchall()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, {"users": [serialize_user(r) for r in rows]})
            return

        if path == "/api/log":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    rows = conn.execute(
                        """
                        SELECT id, revision, username, action, created_at
                        FROM edit_log
                        ORDER BY id DESC
                        LIMIT 60
                        """
                    ).fetchall()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(
                HTTPStatus.OK,
                {"entries": [serialize_log_entry(r) for r in rows]},
            )
            return

        if path == "/api/coaches":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    rows = conn.execute(
                        "SELECT * FROM coaches ORDER BY sort_order ASC, name COLLATE NOCASE ASC"
                    ).fetchall()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, {"coaches": [serialize_coach(r) for r in rows]})
            return

        if path == "/api/practice-sessions":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    rows = conn.execute(
                        "SELECT * FROM practice_sessions ORDER BY sort_order ASC, created_at ASC"
                    ).fetchall()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, {"sessions": [serialize_practice_session(r) for r in rows]})
            return

        if path == "/api/archive":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    rows = conn.execute(
                        "SELECT season, payload_json, updated_by, updated_at FROM season_archive ORDER BY season ASC"
                    ).fetchall()
                    conn.commit()
                finally:
                    conn.close()
            seasons = {}
            for r in rows:
                try:
                    payload = json.loads(r["payload_json"]) if r["payload_json"] else {}
                except Exception:
                    payload = {}
                seasons[r["season"]] = {
                    "season": r["season"],
                    "summary": str(payload.get("summary", "")),
                    "photos": payload.get("photos") if isinstance(payload.get("photos"), list) else [],
                    "matches": payload.get("matches") if isinstance(payload.get("matches"), list) else [],
                    "players": payload.get("players") if isinstance(payload.get("players"), list) else [],
                    "updatedBy": r["updated_by"],
                    "updatedAt": r["updated_at"],
                }
            self.send_json(HTTPStatus.OK, {"seasons": seasons})
            return

        if path == "/api/players":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    rows = conn.execute(
                        """
                        SELECT * FROM players
                        ORDER BY
                            CASE primary_pos
                                WHEN 'GK' THEN 0
                                WHEN 'DEF' THEN 1
                                WHEN 'MID' THEN 2
                                WHEN 'FWD' THEN 3
                                ELSE 4
                            END,
                            full_name COLLATE NOCASE ASC
                        """
                    ).fetchall()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(
                HTTPStatus.OK,
                {"players": [serialize_player(r) for r in rows]},
            )
            return

        if path == "/api/stream":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                finally:
                    conn.close()

            client_q: queue.Queue = queue.Queue(maxsize=48)
            with _SSE_LOCK:
                _SSE_CLIENTS.add(client_q)

            try:
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache, no-transform")
                self.send_header("Connection", "keep-alive")
                self.send_header("X-Accel-Buffering", "no")
                self.end_headers()
                self.wfile.write(b": connected\n\n")
                self.wfile.flush()

                while True:
                    try:
                        msg = client_q.get(timeout=15)
                        self.wfile.write(msg.encode("utf-8"))
                    except queue.Empty:
                        self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                pass
            finally:
                with _SSE_LOCK:
                    _SSE_CLIENTS.discard(client_q)
            return

        if path == "/api/ai/status":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, ai_coach.get_ai_status())
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})

    def do_POST(self) -> None:
        path = urlparse(self.path).path

        if path == "/api/auth/register":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            display_name = str(data.get("username", "")).strip()
            password = str(data.get("password", ""))
            remember = bool(data.get("remember", True))

            if not USERNAME_RE.match(display_name):
                self.send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"error": "Username must be 2-24 characters (letters, numbers, spaces, . _ -)."},
                )
                return
            if len(password) < 4:
                self.send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"error": "Password must be at least 4 characters long."},
                )
                return

            salt_hex, pw_hash = hash_password(password)
            now_iso = utc_now_iso()
            with DB_LOCK:
                conn = get_conn()
                try:
                    existing = conn.execute(
                        "SELECT id FROM users WHERE username = ?",
                        (display_name,),
                    ).fetchone()
                    if existing:
                        self.send_json(
                            HTTPStatus.CONFLICT,
                            {"error": "That username is already registered. Please sign in instead."},
                        )
                        return
                    u_cnt = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
                    role = "admin" if u_cnt == 0 else "viewer"
                    cur = conn.execute(
                        """
                        INSERT INTO users (username, display_name, password_salt, password_hash, created_at, role)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (display_name, display_name, salt_hex, pw_hash, now_iso, role),
                    )
                    user_id = cur.lastrowid
                    token = create_session(conn, user_id, remember)
                    user_row = conn.execute(
                        "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
                        (user_id,),
                    ).fetchone()
                    log_auth_event(conn, user_id, display_name, "Registered account", now_iso)
                    conn.commit()
                finally:
                    conn.close()

            broadcast_event("log", {"by": display_name, "action": "Registered account"})

            self.send_json(
                HTTPStatus.CREATED,
                {"user": serialize_user(user_row), "hasUsers": True},
                extra_headers=[("Set-Cookie", self.make_session_cookie(token, remember))],
            )
            return

        if path == "/api/auth/login":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            username = str(data.get("username", "")).strip()
            password = str(data.get("password", ""))
            remember = bool(data.get("remember", True))

            if not username or not password:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Enter both username and password."})
                return

            with DB_LOCK:
                conn = get_conn()
                try:
                    row = conn.execute(
                        """
                        SELECT id, username, display_name, role, password_salt, password_hash, created_at
                        FROM users
                        WHERE username = ?
                        """,
                        (username,),
                    ).fetchone()
                    if not row or not verify_password(password, row["password_salt"], row["password_hash"]):
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid username or password."})
                        return
                    token = create_session(conn, row["id"], remember)
                    log_auth_event(conn, row["id"], row["display_name"], "Signed in", utc_now_iso())
                    conn.commit()
                finally:
                    conn.close()

            broadcast_event("log", {"by": row["display_name"], "action": "Signed in"})

            self.send_json(
                HTTPStatus.OK,
                {"user": serialize_user(row)},
                extra_headers=[("Set-Cookie", self.make_session_cookie(token, remember))],
            )
            return

        if path == "/api/players/sync-sheet":
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    actor = user["display_name"]
                finally:
                    conn.close()
            try:
                result = sync_players_from_sheet(f"{actor} (Sheet Sync)")
            except Exception as exc:
                self.send_json(HTTPStatus.BAD_GATEWAY, {"error": f"Failed to reach Google Sheet: {exc}"})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    rows = conn.execute(
                        """
                        SELECT * FROM players
                        ORDER BY
                            CASE primary_pos
                                WHEN 'GK' THEN 0
                                WHEN 'DEF' THEN 1
                                WHEN 'MID' THEN 2
                                WHEN 'FWD' THEN 3
                                ELSE 4
                            END,
                            full_name COLLATE NOCASE ASC
                        """
                    ).fetchall()
                finally:
                    conn.close()
            self.send_json(
                HTTPStatus.OK,
                {**result, "players": [serialize_player(r) for r in rows]},
            )
            return

        if path == "/api/coaches":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            name = str(data.get("name", "")).strip()[:48]
            role = str(data.get("role", "Coach")).strip()[:40] or "Coach"
            notes = str(data.get("notes", "")).strip()[:300]
            if not name:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Coach name is required."})
                return
            cid = f"coach-{secrets.token_hex(6)}"
            now_iso = utc_now_iso()
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    max_order = conn.execute("SELECT COALESCE(MAX(sort_order), -1) FROM coaches").fetchone()[0]
                    conn.execute(
                        """
                        INSERT INTO coaches (id, name, role, notes, sort_order, updated_by, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (cid, name, role, notes, int(max_order) + 1, user["display_name"], now_iso),
                    )
                    row = conn.execute("SELECT * FROM coaches WHERE id = ?", (cid,)).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.CREATED, {"coach": serialize_coach(row)})
            return

        if path == "/api/auth/google":
            client_id = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
            if not client_id:
                self.send_json(HTTPStatus.SERVICE_UNAVAILABLE, {"error": "Google Sign-In is not configured on this server."})
                return
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            credential = str(data.get("credential", "")).strip()
            remember = bool(data.get("remember", True))
            if not credential:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Missing Google credential token."})
                return
            try:
                verify_url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(credential, safe="")
                with urllib.request.urlopen(verify_url, timeout=8) as resp:
                    g_payload = json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError:
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid or expired Google token."})
                return
            except Exception:
                self.send_json(HTTPStatus.BAD_GATEWAY, {"error": "Could not verify token with Google. Please try again."})
                return

            iss_ok = g_payload.get("iss") in ("accounts.google.com", "https://accounts.google.com")
            aud_ok = g_payload.get("aud") == client_id
            try:
                exp_ok = int(g_payload.get("exp", 0)) > int(time.time())
            except (TypeError, ValueError):
                exp_ok = False
            verified = str(g_payload.get("email_verified", "")).lower() == "true"
            email = str(g_payload.get("email", "")).strip().lower()
            sub = str(g_payload.get("sub", "")).strip()
            if not (iss_ok and aud_ok and exp_ok and verified and email and sub):
                self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Google account verification failed."})
                return

            now_iso = utc_now_iso()
            action_label = "Signed in with Google"
            with DB_LOCK:
                conn = get_conn()
                try:
                    user_row = conn.execute(
                        "SELECT id, username, display_name, role, created_at FROM users WHERE google_sub = ?",
                        (sub,),
                    ).fetchone()
                    if not user_row:
                        by_email = conn.execute(
                            "SELECT id, username, display_name, role, created_at FROM users WHERE LOWER(email) = ?",
                            (email,),
                        ).fetchone()
                        if by_email:
                            conn.execute(
                                "UPDATE users SET google_sub = ?, email = ? WHERE id = ?",
                                (sub, email, by_email["id"]),
                            )
                            user_row = by_email
                    if not user_row:
                        raw_base = re.sub(r"[^A-Za-z0-9 ._-]", "", str(g_payload.get("name") or email.split("@")[0] or "User"))
                        raw_base = re.sub(r"\s+", " ", raw_base).strip()[:20]
                        base_name = raw_base if len(raw_base) >= 2 else "Google User"
                        display_name = base_name
                        suffix = 2
                        while conn.execute("SELECT 1 FROM users WHERE username = ?", (display_name,)).fetchone():
                            tail = f" {suffix}"
                            suffix += 1
                            display_name = base_name[: max(2, 24 - len(tail))] + tail
                        u_cnt = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
                        role = "admin" if u_cnt == 0 else "viewer"
                        salt_hex, pw_hash = hash_password(secrets.token_hex(32))
                        cur = conn.execute(
                            """
                            INSERT INTO users (username, display_name, password_salt, password_hash, created_at, role, email, google_sub)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (display_name, display_name, salt_hex, pw_hash, now_iso, role, email, sub),
                        )
                        user_row = conn.execute(
                            "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
                            (cur.lastrowid,),
                        ).fetchone()
                        action_label = "Registered via Google"
                    token = create_session(conn, user_row["id"], remember)
                    log_auth_event(conn, user_row["id"], user_row["display_name"], action_label, now_iso)
                    conn.commit()
                finally:
                    conn.close()

            broadcast_event("log", {"by": user_row["display_name"], "action": action_label})
            self.send_json(
                HTTPStatus.OK,
                {"user": serialize_user(user_row), "hasUsers": True},
                extra_headers=[("Set-Cookie", self.make_session_cookie(token, remember))],
            )
            return

        if path == "/api/auth/logout":
            token = self.get_session_token()
            logout_name = None
            if token:
                with DB_LOCK:
                    conn = get_conn()
                    try:
                        u_row = conn.execute(
                            """
                            SELECT u.id, u.display_name
                            FROM sessions s
                            JOIN users u ON u.id = s.user_id
                            WHERE s.token = ?
                            """,
                            (token,),
                        ).fetchone()
                        if u_row:
                            logout_name = u_row["display_name"]
                            log_auth_event(conn, u_row["id"], logout_name, "Signed out", utc_now_iso())
                        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                        conn.commit()
                    finally:
                        conn.close()
            if logout_name:
                broadcast_event("log", {"by": logout_name, "action": "Signed out"})
            self.send_json(
                HTTPStatus.OK,
                {"ok": True},
                extra_headers=[("Set-Cookie", self.clear_session_cookie())],
            )
            return

        if path == "/api/live-draw":
            # Ephemeral SSE relay for live laser pointer & real-time Telestrator drawing
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                finally:
                    conn.close()
            action = str(data.get("action") or "").strip()
            if action not in ("laser", "laser_off", "stroke_sync", "undo", "clear"):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid draw action."})
                return
            payload = {
                "action": action,
                "clientId": str(data.get("clientId") or "")[:64],
                "by": user["display_name"],
            }
            if action == "laser":
                try:
                    payload["x"] = round(max(0.0, min(100.0, float(data.get("x", 50)))), 2)
                    payload["y"] = round(max(0.0, min(100.0, float(data.get("y", 50)))), 2)
                except (TypeError, ValueError):
                    self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid laser coordinates."})
                    return
                payload["color"] = str(data.get("color") or "#fb7185")[:16]
            elif action == "stroke_sync":
                raw_strokes = data.get("strokes")
                if isinstance(raw_strokes, list):
                    payload["strokes"] = raw_strokes[-40:]
            broadcast_event("live_draw", payload)
            self.send_json(HTTPStatus.OK, {"ok": True})
            return

        if path == "/api/live-move":
            # Ultra-fast ephemeral relay for live drag frames (no SQLite write, no edit_log spam)
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                finally:
                    conn.close()
            kind = str(data.get("kind") or "").strip()
            if kind not in ("player", "ball", "opp"):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid move kind."})
                return
            try:
                x = max(0.0, min(100.0, float(data.get("x", 50))))
                y = max(0.0, min(100.0, float(data.get("y", 50))))
            except (TypeError, ValueError):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid coordinates."})
                return
            payload = {
                "kind": kind,
                "id": data.get("id"),
                "teamId": str(data.get("teamId") or "")[:64],
                "x": round(x, 2),
                "y": round(y, 2),
                "clientId": str(data.get("clientId") or "")[:64],
                "by": user["display_name"],
            }
            broadcast_event("live_move", payload)
            self.send_json(HTTPStatus.OK, {"ok": True})
            return

        if path == "/api/ai":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            message = str(data.get("message") or "").strip()[:2000]
            history = data.get("history") if isinstance(data.get("history"), list) else []
            audio_b64 = data.get("audioBase64")
            audio_mime = data.get("audioMimeType")
            if audio_b64 is not None and not isinstance(audio_b64, str):
                audio_b64 = None
            if audio_mime is not None and not isinstance(audio_mime, str):
                audio_mime = None
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    result = ai_coach.handle_ai_message(
                        conn, user, message, history=history, audio_b64=audio_b64, audio_mime=audio_mime
                    )
                    conn.commit()
                finally:
                    conn.close()
            if result.get("syncSheet"):
                try:
                    sync_res = sync_players_from_sheet(f"{user['display_name']} (via AI)")
                    msg = f"Synced Google Sheet: {sync_res['matched']} matched, {sync_res['updated']} updated"
                    result.setdefault("actions", []).append(msg)
                    result["refreshPlayers"] = True
                    result["refreshLog"] = True
                    result["reply"] = f"{msg}."
                except Exception as exc:
                    result["reply"] = f"Could not sync Google Sheet: {exc}"
                result.pop("syncSheet", None)
            if result.get("refreshBoard"):
                with DB_LOCK:
                    conn2 = get_conn()
                    try:
                        r2 = conn2.execute(
                            "SELECT payload_json, revision, updated_by_name, updated_at, last_action FROM board_state WHERE id = 1"
                        ).fetchone()
                    finally:
                        conn2.close()
                if r2 and r2["payload_json"]:
                    broadcast_event("board", {"meta": serialize_meta(r2), "state": json.loads(r2["payload_json"]), "clientId": ""})
            if result.get("refreshPlayers"):
                broadcast_event("players", {"by": f"{user['display_name']} (via AI)"})
            if result.get("refreshArchive"):
                broadcast_event("archive", {"by": f"{user['display_name']} (via AI)"})
            self.send_json(HTTPStatus.OK, result)
            return

        if path == "/api/ai/play":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            prompt = str(data.get("prompt") or "").strip()[:240]
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    result = ai_coach.generate_custom_play(conn, prompt)
                finally:
                    conn.close()
            status = HTTPStatus.OK if result.get("ok") else HTTPStatus.BAD_REQUEST
            self.send_json(status, result)
            return

        if path == "/api/ai/confirm":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            confirm_id = str(data.get("confirmId") or "").strip()
            approve = bool(data.get("approve", False))
            if not confirm_id:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Missing confirmation ID."})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    result = ai_coach.execute_confirmed_action(conn, user, confirm_id, approve)
                    conn.commit()
                finally:
                    conn.close()
            status = HTTPStatus.OK if result.get("ok") else HTTPStatus.NOT_FOUND
            if result.get("ok") and not result.get("cancelled"):
                if result.get("refreshBoard"):
                    with DB_LOCK:
                        conn2 = get_conn()
                        try:
                            r2 = conn2.execute(
                                "SELECT payload_json, revision, updated_by_name, updated_at, last_action FROM board_state WHERE id = 1"
                            ).fetchone()
                        finally:
                            conn2.close()
                    if r2 and r2["payload_json"]:
                        broadcast_event("board", {"meta": serialize_meta(r2), "state": json.loads(r2["payload_json"]), "clientId": ""})
                if result.get("refreshPlayers"):
                    broadcast_event("players", {"by": f"{user['display_name']} (via AI)"})
                if result.get("refreshArchive"):
                    broadcast_event("archive", {"by": f"{user['display_name']} (via AI)"})
            self.send_json(status, result)
            return

        if path == "/api/practice-sessions":
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            now_iso = utc_now_iso()
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    max_row = conn.execute(
                        "SELECT COALESCE(MAX(sort_order), -1) AS mx, COUNT(*) AS cnt FROM practice_sessions"
                    ).fetchone()
                    next_order = int(max_row["mx"]) + 1
                    next_num = int(max_row["cnt"]) + 1
                    title = str(data.get("title", "")).strip()[:80] or f"Practice Session {next_num}"
                    session_date = str(data.get("sessionDate", "")).strip()[:20]
                    focus = str(data.get("focus", "")).strip()[:80]
                    general_notes = str(data.get("generalNotes", "")).strip()[:4000]
                    player_notes = _normalize_practice_player_notes(data.get("playerNotes", []))
                    photos, _ = _normalize_practice_photos(
                        data.get("photos", []), [], user["display_name"], now_iso
                    )
                    sid = f"ps-{secrets.token_hex(6)}"
                    conn.execute(
                        """
                        INSERT INTO practice_sessions
                            (id, title, session_date, focus, general_notes, player_notes_json, photos_json,
                             sort_order, created_by, created_at, updated_by, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            sid,
                            title,
                            session_date,
                            focus,
                            general_notes,
                            json.dumps(player_notes, separators=(",", ":")),
                            json.dumps(photos, separators=(",", ":")),
                            next_order,
                            user["display_name"],
                            now_iso,
                            user["display_name"],
                            now_iso,
                        ),
                    )
                    created = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (sid,)).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            serialized = serialize_practice_session(created)
            broadcast_event("practice", {"id": sid, "action": "create", "by": user["display_name"]})
            self.send_json(HTTPStatus.CREATED, {"session": serialized})
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})

    def do_PUT(self) -> None:
        path = urlparse(self.path).path

        m_role = re.match(r"^/api/users/(\d+)/role$", path)
        if m_role:
            target_id = int(m_role.group(1))
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            next_role = data.get("role")
            if next_role not in ("admin", "viewer"):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Role must be admin or viewer."})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    target = conn.execute(
                        "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
                        (target_id,),
                    ).fetchone()
                    if not target:
                        self.send_json(HTTPStatus.NOT_FOUND, {"error": "User not found."})
                        return
                    if target["role"] == "admin" and next_role == "viewer":
                        adm_cnt = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0]
                        if adm_cnt <= 1:
                            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Cannot demote the last remaining admin."})
                            return
                    conn.execute("UPDATE users SET role = ? WHERE id = ?", (next_role, target_id))
                    conn.commit()
                    updated = conn.execute(
                        "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
                        (target_id,),
                    ).fetchone()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, {"user": serialize_user(updated)})
            return

        if path.startswith("/api/practice-sessions/"):
            sid = path[len("/api/practice-sessions/"):].strip()
            if not sid or "/" in sid or len(sid) > 48:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid session ID."})
                return
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            now_iso = utc_now_iso()
            removed_files: list[str] = []
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    existing = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (sid,)).fetchone()
                    if not existing:
                        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Practice session not found."})
                        return
                    try:
                        existing_photos = json.loads(existing["photos_json"]) if existing["photos_json"] else []
                    except Exception:
                        existing_photos = []
                    title = str(data.get("title", existing["title"])).strip()[:80] or existing["title"]
                    session_date = str(data.get("sessionDate", existing["session_date"])).strip()[:20]
                    focus = str(data.get("focus", existing["focus"])).strip()[:80]
                    general_notes = str(data.get("generalNotes", existing["general_notes"])).strip()[:4000]
                    player_notes = (
                        _normalize_practice_player_notes(data["playerNotes"])
                        if "playerNotes" in data
                        else json.loads(existing["player_notes_json"] or "[]")
                    )
                    if "photos" in data:
                        photos, removed_files = _normalize_practice_photos(
                            data["photos"], existing_photos, user["display_name"], now_iso
                        )
                    else:
                        photos = existing_photos
                    conn.execute(
                        """
                        UPDATE practice_sessions
                        SET title = ?, session_date = ?, focus = ?, general_notes = ?,
                            player_notes_json = ?, photos_json = ?, updated_by = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            title,
                            session_date,
                            focus,
                            general_notes,
                            json.dumps(player_notes, separators=(",", ":")),
                            json.dumps(photos, separators=(",", ":")),
                            user["display_name"],
                            now_iso,
                            sid,
                        ),
                    )
                    updated = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (sid,)).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            _cleanup_practice_photo_files(removed_files)
            serialized = serialize_practice_session(updated)
            broadcast_event("practice", {"id": sid, "action": "update", "by": user["display_name"]})
            self.send_json(HTTPStatus.OK, {"session": serialized})
            return

        if path.startswith("/api/coaches/"):
            coach_id = path[len("/api/coaches/"):].strip()
            if not coach_id or "/" in coach_id or len(coach_id) > 48:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid coach ID."})
                return
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    existing = conn.execute("SELECT * FROM coaches WHERE id = ?", (coach_id,)).fetchone()
                    if not existing:
                        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Coach not found."})
                        return
                    name = str(data.get("name", existing["name"])).strip()[:48] or existing["name"]
                    role = str(data.get("role", existing["role"])).strip()[:40] or "Coach"
                    notes = str(data.get("notes", existing["notes"])).strip()[:300]
                    now_iso = utc_now_iso()
                    conn.execute(
                        """
                        UPDATE coaches
                        SET name = ?, role = ?, notes = ?, updated_by = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (name, role, notes, user["display_name"], now_iso, coach_id),
                    )
                    updated = conn.execute("SELECT * FROM coaches WHERE id = ?", (coach_id,)).fetchone()
                    conn.commit()
                finally:
                    conn.close()
            self.send_json(HTTPStatus.OK, {"coach": serialize_coach(updated)})
            return

        if path.startswith("/api/archive/"):
            season = path[len("/api/archive/"):].strip()
            if season not in VALID_ARCHIVE_SEASONS:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Season must be 2025 or 2026."})
                return
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return

            summary = str(data.get("summary", "")).strip()[:500]
            raw_photos = data.get("photos", [])
            raw_matches = data.get("matches", [])
            raw_players = data.get("players", [])
            raw_action = data.get("action")
            action = str(raw_action).strip()[:160] if raw_action else f"Updated MSL {season} archive"

            photos = []
            if isinstance(raw_photos, list):
                for item in raw_photos[:40]:
                    if not isinstance(item, dict):
                        continue
                    src = str(item.get("dataUrl", "")).strip()
                    if not re.match(r"^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$", src):
                        continue
                    photos.append({
                        "id": str(item.get("id") or secrets.token_hex(6))[:32],
                        "caption": str(item.get("caption", "")).strip()[:140],
                        "dataUrl": src,
                        "addedBy": str(item.get("addedBy", "")).strip()[:32],
                        "addedAt": str(item.get("addedAt", "")).strip()[:40],
                    })

            matches = []
            if isinstance(raw_matches, list):
                for item in raw_matches[:100]:
                    if not isinstance(item, dict):
                        continue
                    opp = str(item.get("opponent", "")).strip()[:60]
                    if not opp:
                        continue
                    try:
                        bf_score = max(0, min(99, int(item.get("bfScore", 0))))
                        opp_score = max(0, min(99, int(item.get("oppScore", 0))))
                    except (TypeError, ValueError):
                        continue
                    matches.append({
                        "id": str(item.get("id") or secrets.token_hex(6))[:32],
                        "opponent": opp,
                        "bfScore": bf_score,
                        "oppScore": opp_score,
                        "round": str(item.get("round", "")).strip()[:40],
                        "date": str(item.get("date", "")).strip()[:30],
                        "scorers": str(item.get("scorers", "")).strip()[:200],
                    })

            past_players = []
            if isinstance(raw_players, list):
                for item in raw_players[:60]:
                    if not isinstance(item, dict):
                        continue
                    name = str(item.get("name", "")).strip()[:48]
                    if not name:
                        continue
                    pos = str(item.get("pos", "MID")).upper().strip()
                    if pos not in VALID_PRIMARY_POS:
                        pos = "MID"
                    jnum = None
                    raw_num = item.get("jerseyNumber")
                    if raw_num not in (None, "", "null"):
                        try:
                            n = int(raw_num)
                            if 1 <= n <= 99:
                                jnum = n
                        except (TypeError, ValueError):
                            jnum = None
                    past_players.append({
                        "id": str(item.get("id") or secrets.token_hex(6))[:32],
                        "name": name,
                        "pos": pos,
                        "jerseyNumber": jnum,
                        "note": str(item.get("note", "")).strip()[:60],
                    })

            payload = {
                "summary": summary,
                "photos": photos,
                "matches": matches,
                "players": past_players,
            }
            payload_json = json.dumps(payload, separators=(",", ":"))
            now_iso = utc_now_iso()

            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    conn.execute(
                        """
                        INSERT INTO season_archive (season, payload_json, updated_by, updated_at)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(season) DO UPDATE SET
                            payload_json = excluded.payload_json,
                            updated_by = excluded.updated_by,
                            updated_at = excluded.updated_at
                        """,
                        (season, payload_json, user["display_name"], now_iso),
                    )
                    conn.commit()
                finally:
                    conn.close()

            broadcast_event("archive", {"season": season, "by": user["display_name"]})
            self.send_json(
                HTTPStatus.OK,
                {
                    "season": {
                        "season": season,
                        **payload,
                        "updatedBy": user["display_name"],
                        "updatedAt": now_iso,
                    }
                },
            )
            return

        if path.startswith("/api/players/"):
            player_id = path[len("/api/players/"):].strip()
            if not player_id or "/" in player_id or len(player_id) > 40:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid player ID."})
                return
            data, err = self.read_json_body()
            if err:
                self.send_json(err[0], {"error": err[1]})
                return

            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    existing = conn.execute("SELECT * FROM players WHERE id = ?", (player_id,)).fetchone()
                    if not existing:
                        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Player not found."})
                        return

                    short_name = str(data.get("name", existing["short_name"])).strip()[:20] or existing["short_name"]
                    full_name = str(data.get("fullName", existing["full_name"])).strip()[:48] or existing["full_name"]
                    primary_pos = str(data.get("pos", existing["primary_pos"])).upper().strip()
                    if primary_pos not in VALID_PRIMARY_POS:
                        self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Primary position must be GK, DEF, MID, or FWD."})
                        return

                    specific_role = str(data.get("specificRole", existing["specific_role"])).upper().strip()
                    if specific_role and specific_role not in VALID_SPECIFIC_ROLES:
                        self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid specific role."})
                        return

                    secondary_pos = str(data.get("secondaryPos", existing["secondary_pos"])).strip()[:40]
                    preferred_foot = str(data.get("preferredFoot", existing["preferred_foot"])).strip()
                    if preferred_foot not in VALID_FEET:
                        preferred_foot = "Right"

                    raw_num = data.get("jerseyNumber", existing["jersey_number"])
                    jersey_number = None
                    if raw_num not in (None, "", "null"):
                        try:
                            num = int(raw_num)
                            if 1 <= num <= 99:
                                jersey_number = num
                        except (TypeError, ValueError):
                            jersey_number = None

                    pace = clamp_stat(data.get("pace"), existing["pace"])
                    shooting = clamp_stat(data.get("shooting"), existing["shooting"])
                    passing = clamp_stat(data.get("passing"), existing["passing"])
                    dribbling = clamp_stat(data.get("dribbling"), existing["dribbling"])
                    defending = clamp_stat(data.get("defending"), existing["defending"])
                    stamina = clamp_stat(data.get("stamina"), existing["stamina"])
                    notes = str(data.get("notes", existing["notes"])).strip()[:400]
                    instagram_url = sanitize_instagram_url(data.get("instagramUrl", existing["instagram_url"]))
                    contact = re.sub(r"[^\d+\-\s()]", "", str(data.get("contact", existing["contact"])).strip())[:32]
                    avail_raw = str(data.get("availability", existing["availability"])).strip().upper()
                    availability = avail_raw if avail_raw in VALID_AVAILABILITY else (existing["availability"] or "FIT")
                    now_iso = utc_now_iso()

                    conn.execute(
                        """
                        UPDATE players
                        SET short_name = ?,
                            full_name = ?,
                            primary_pos = ?,
                            specific_role = ?,
                            secondary_pos = ?,
                            jersey_number = ?,
                            preferred_foot = ?,
                            pace = ?,
                            shooting = ?,
                            passing = ?,
                            dribbling = ?,
                            defending = ?,
                            stamina = ?,
                            notes = ?,
                            instagram_url = ?,
                            contact = ?,
                            availability = ?,
                            updated_by = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            short_name, full_name, primary_pos, specific_role, secondary_pos,
                            jersey_number, preferred_foot, pace, shooting, passing,
                            dribbling, defending, stamina, notes,
                            instagram_url, contact, availability,
                            user["display_name"], now_iso, player_id,
                        ),
                    )
                    updated = conn.execute("SELECT * FROM players WHERE id = ?", (player_id,)).fetchone()
                    conn.commit()
                finally:
                    conn.close()

            broadcast_event("players", {"playerId": player_id, "by": user["display_name"]})
            self.send_json(HTTPStatus.OK, {"player": serialize_player(updated)})
            return

        if path != "/api/state":
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})
            return

        data, err = self.read_json_body()
        if err:
            self.send_json(err[0], {"error": err[1]})
            return
        board_state = data.get("state")
        if not isinstance(board_state, dict):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "State must be a JSON object."})
            return

        raw_action = data.get("action")
        action = str(raw_action).strip()[:160] if raw_action else "Updated tactical board"
        if not action:
            action = "Updated tactical board"

        payload_json = json.dumps(board_state, separators=(",", ":"))
        now_iso = utc_now_iso()

        with DB_LOCK:
            conn = get_conn()
            try:
                user = self.get_authenticated_user(conn)
                if not user:
                    self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                    return
                if user["role"] != "admin":
                    self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                    return
                conn.execute(
                    """
                    UPDATE board_state
                    SET payload_json = ?,
                        revision = revision + 1,
                        updated_by_user_id = ?,
                        updated_by_name = ?,
                        updated_at = ?,
                        last_action = ?
                    WHERE id = 1
                    """,
                    (payload_json, user["id"], user["display_name"], now_iso, action),
                )
                row = conn.execute(
                    "SELECT revision, updated_by_name, updated_at, last_action FROM board_state WHERE id = 1"
                ).fetchone()
                conn.commit()
            finally:
                conn.close()

        client_id = str(self.headers.get("X-Client-Id") or "").strip()[:64]
        meta_obj = serialize_meta(row)
        broadcast_event("board", {"meta": meta_obj, "state": board_state, "clientId": client_id})
        self.send_json(HTTPStatus.OK, {"meta": meta_obj})

    def do_DELETE(self) -> None:
        path = urlparse(self.path).path
        if path.startswith("/api/practice-sessions/"):
            sid = path[len("/api/practice-sessions/"):].strip()
            if not sid or "/" in sid or len(sid) > 48:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid session ID."})
                return
            removed_files: list[str] = []
            with DB_LOCK:
                conn = get_conn()
                try:
                    user = self.get_authenticated_user(conn)
                    if not user:
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                        return
                    if user["role"] != "admin":
                        self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                        return
                    existing = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (sid,)).fetchone()
                    if not existing:
                        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Practice session not found."})
                        return
                    try:
                        existing_photos = json.loads(existing["photos_json"]) if existing["photos_json"] else []
                    except Exception:
                        existing_photos = []
                    removed_files = [
                        fn
                        for fn in (_practice_photo_filename_from_url(str(p.get("url", ""))) for p in existing_photos)
                        if fn
                    ]
                    conn.execute("DELETE FROM practice_sessions WHERE id = ?", (sid,))
                    conn.commit()
                finally:
                    conn.close()
            _cleanup_practice_photo_files(removed_files)
            broadcast_event("practice", {"id": sid, "action": "delete", "by": user["display_name"]})
            self.send_json(HTTPStatus.OK, {"ok": True})
            return

        if not path.startswith("/api/coaches/"):
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})
            return
        coach_id = path[len("/api/coaches/"):].strip()
        if not coach_id or "/" in coach_id or len(coach_id) > 48:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid coach ID."})
            return
        with DB_LOCK:
            conn = get_conn()
            try:
                user = self.get_authenticated_user(conn)
                if not user:
                    self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required."})
                    return
                if user["role"] != "admin":
                    self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access required."})
                    return
                existing = conn.execute("SELECT * FROM coaches WHERE id = ?", (coach_id,)).fetchone()
                if not existing:
                    self.send_json(HTTPStatus.NOT_FOUND, {"error": "Coach not found."})
                    return
                conn.execute("DELETE FROM coaches WHERE id = ?", (coach_id,))
                conn.commit()
            finally:
                conn.close()
        self.send_json(HTTPStatus.OK, {"ok": True})


def main() -> None:
    parser = argparse.ArgumentParser(description="Benzofury FC Tactical Studio server")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")))
    args = parser.parse_args()

    init_db()
    start_sheet_sync_loop()
    server = ThreadingHTTPServer((args.host, args.port), TacticalStudioHandler)
    print(f"Benzofury FC Tactical Studio running at http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
