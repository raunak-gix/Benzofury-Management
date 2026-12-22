#!/usr/bin/env python3
"""
Local HTTP + SQLite backend for Benzofury FC Tactical Studio.
Provides salted PBKDF2 user registration/login, persistent sessions,
and shared tactical board state so each user picks up from the last stage.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
INDEX_PATH = BASE_DIR / "index.html"
LOGO_PATH = BASE_DIR / "benzofury-logo.png"
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "tactical_studio.db"

SESSION_COOKIE_NAME = "bf_session"
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days
PBKDF2_ITERATIONS = 200_000
MAX_BODY_BYTES = 2 * 1024 * 1024  # 2 MB

USERNAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$")
DB_LOCK = threading.Lock()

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
    ("aryan",     "Aryan",     "Aryan",                "MID", "RM",  "RWB, RW"),
    ("jishnu",    "Jishnu",    "Jishnu Mondal",        "MID", "CAM", "CM, CF"),
    ("sub-8",     "Sloke",     "Sloke Das",            "MID", "CM",  "CDM"),
    ("kundan",    "Kundan",    "Kundan Kumar Mahato",  "FWD", "ST",  "CF"),
    ("sub-4",     "Rittik",    "Rittik Mandal",        "FWD", "ST",  "LW, RW"),
    ("sub-5",     "Sourin",    "Sourin Bhunia",        "FWD", "ST",  "CF"),
    ("sub-7",     "Suman",     "Suman Bera",           "FWD", "RW",  "ST"),
    ("sub-6",     "Asifur",    "Asifur Rahaman",       "FWD", "LW",  "ST"),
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
                    created_at TEXT NOT NULL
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

                INSERT OR IGNORE INTO board_state (id, payload_json, revision)
                VALUES (1, NULL, 0);
                """
            )
            # Migrate existing DBs that predate last_action column.
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(board_state)").fetchall()}
            if "last_action" not in cols:
                conn.execute("ALTER TABLE board_state ADD COLUMN last_action TEXT")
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
    return {
        "id": row["id"],
        "username": row["username"],
        "displayName": row["display_name"],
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
        "updatedBy": row["updated_by"],
        "updatedAt": row["updated_at"],
    }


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
            SELECT u.id, u.username, u.display_name, u.created_at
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
            if not LOGO_PATH.is_file():
                self.send_response(HTTPStatus.NO_CONTENT)
                self.end_headers()
                return
            body = LOGO_PATH.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/manifest.webmanifest":
            manifest_path = BASE_DIR / "manifest.webmanifest"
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
            sw_path = BASE_DIR / "sw.js"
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
            icon_path = BASE_DIR / path.lstrip("/")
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
            if not INDEX_PATH.is_file():
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "index.html not found."})
                return
            body = INDEX_PATH.read_bytes()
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
                    cur = conn.execute(
                        """
                        INSERT INTO users (username, display_name, password_salt, password_hash, created_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (display_name, display_name, salt_hex, pw_hash, now_iso),
                    )
                    user_id = cur.lastrowid
                    token = create_session(conn, user_id, remember)
                    user_row = conn.execute(
                        "SELECT id, username, display_name, created_at FROM users WHERE id = ?",
                        (user_id,),
                    ).fetchone()
                    conn.commit()
                finally:
                    conn.close()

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
                        SELECT id, username, display_name, password_salt, password_hash, created_at
                        FROM users
                        WHERE username = ?
                        """,
                        (username,),
                    ).fetchone()
                    if not row or not verify_password(password, row["password_salt"], row["password_hash"]):
                        self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid username or password."})
                        return
                    token = create_session(conn, row["id"], remember)
                    conn.commit()
                finally:
                    conn.close()

            self.send_json(
                HTTPStatus.OK,
                {"user": serialize_user(row)},
                extra_headers=[("Set-Cookie", self.make_session_cookie(token, remember))],
            )
            return

        if path == "/api/auth/logout":
            token = self.get_session_token()
            if token:
                with DB_LOCK:
                    conn = get_conn()
                    try:
                        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                        conn.commit()
                    finally:
                        conn.close()
            self.send_json(
                HTTPStatus.OK,
                {"ok": True},
                extra_headers=[("Set-Cookie", self.clear_session_cookie())],
            )
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})

    def do_PUT(self) -> None:
        path = urlparse(self.path).path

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
                            updated_by = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            short_name, full_name, primary_pos, specific_role, secondary_pos,
                            jersey_number, preferred_foot, pace, shooting, passing,
                            dribbling, defending, stamina, notes,
                            user["display_name"], now_iso, player_id,
                        ),
                    )
                    updated = conn.execute("SELECT * FROM players WHERE id = ?", (player_id,)).fetchone()
                    rev_row = conn.execute("SELECT revision FROM board_state WHERE id = 1").fetchone()
                    rev = int(rev_row["revision"] or 0) if rev_row else 0
                    role_label = specific_role or primary_pos
                    action_text = f"Updated profile: {full_name} ({primary_pos} · {role_label})"
                    conn.execute(
                        """
                        INSERT INTO edit_log (revision, user_id, username, action, created_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (rev, user["id"], user["display_name"], action_text, now_iso),
                    )
                    conn.execute(
                        """
                        DELETE FROM edit_log
                        WHERE id NOT IN (SELECT id FROM edit_log ORDER BY id DESC LIMIT 100)
                        """
                    )
                    conn.commit()
                finally:
                    conn.close()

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
                conn.execute(
                    """
                    INSERT INTO edit_log (revision, user_id, username, action, created_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (int(row["revision"]), user["id"], user["display_name"], action, now_iso),
                )
                conn.execute(
                    """
                    DELETE FROM edit_log
                    WHERE id NOT IN (SELECT id FROM edit_log ORDER BY id DESC LIMIT 100)
                    """
                )
                conn.commit()
            finally:
                conn.close()

        self.send_json(HTTPStatus.OK, {"meta": serialize_meta(row)})


def main() -> None:
    parser = argparse.ArgumentParser(description="Benzofury FC Tactical Studio server")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")))
    args = parser.parse_args()

    init_db()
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
