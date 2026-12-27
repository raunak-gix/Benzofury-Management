#!/usr/bin/env python3
"""
Free-first AI Coach engine for Benzofury FC Tactical Studio.
- Uses Google Gemini API (free tier) with native function calling & audio when GEMINI_API_KEY is set.
- Automatically falls back to a 100% free, offline built-in command & tactical suggestion engine
  when no key is configured or if the API is temporarily rate-limited / unreachable.
- Destructive actions (delete/clear) ALWAYS return a pendingConfirmation requiring explicit approval.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# --------------- Config & .env loader ---------------

def load_local_env(base_dir: Path) -> None:
    """Minimal .env parser (no extra dependencies). Never overrides already-set env vars."""
    env_path = base_dir / ".env"
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


def get_gemini_key() -> str:
    return os.environ.get("GEMINI_API_KEY", "").strip()


def get_gemini_model() -> str:
    return os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"


def get_ai_status() -> dict[str, Any]:
    key = get_gemini_key()
    return {
        "mode": "gemini" if key else "builtin",
        "hasGeminiKey": bool(key),
        "model": get_gemini_model() if key else "built-in-free",
    }


# --------------- Position-specific ratings & OVR ---------------

STAT_KEYS = ("pace", "shooting", "passing", "dribbling", "defending", "stamina")

POSITION_STAT_SCHEMA: dict[str, dict[str, Any]] = {
    "GK": {
        "labels": {
            "pace": "Diving", "shooting": "Handling", "passing": "Kicking",
            "dribbling": "Reflexes", "defending": "Positioning", "stamina": "Speed",
        },
        "weights": {"pace": 0.21, "shooting": 0.20, "passing": 0.10, "dribbling": 0.24, "defending": 0.18, "stamina": 0.07},
    },
    "DEF": {
        "labels": {
            "pace": "Pace", "shooting": "Tackling", "passing": "Passing",
            "dribbling": "Marking", "defending": "Interceptions", "stamina": "Physical",
        },
        "weights": {"pace": 0.12, "shooting": 0.22, "passing": 0.10, "dribbling": 0.20, "defending": 0.20, "stamina": 0.16},
    },
    "MID": {
        "labels": {
            "pace": "Pace", "shooting": "Vision", "passing": "Passing",
            "dribbling": "Dribbling", "defending": "Ball Winning", "stamina": "Stamina",
        },
        "weights": {"pace": 0.10, "shooting": 0.20, "passing": 0.24, "dribbling": 0.20, "defending": 0.12, "stamina": 0.14},
    },
    "FWD": {
        "labels": {
            "pace": "Pace", "shooting": "Finishing", "passing": "Link-Up",
            "dribbling": "Dribbling", "defending": "Shot Power", "stamina": "Positioning",
        },
        "weights": {"pace": 0.18, "shooting": 0.28, "passing": 0.08, "dribbling": 0.18, "defending": 0.12, "stamina": 0.16},
    },
}

STAT_ALIAS_MAP: dict[str, str] = {
    "pace": "pace", "speed": "stamina", "diving": "pace",
    "shooting": "shooting", "handling": "shooting", "tackling": "shooting",
    "tackle": "shooting", "vision": "shooting", "finishing": "shooting", "finish": "shooting",
    "passing": "passing", "pass": "passing", "kicking": "passing", "kick": "passing",
    "link-up": "passing", "linkup": "passing", "link up": "passing",
    "dribbling": "dribbling", "dribble": "dribbling", "reflexes": "dribbling",
    "reflex": "dribbling", "marking": "dribbling", "mark": "dribbling",
    "defending": "defending", "defense": "defending", "defence": "defending",
    "interceptions": "defending", "interception": "defending",
    "ball winning": "defending", "ballwinning": "defending",
    "shot power": "defending", "power": "defending",
    "stamina": "stamina", "physical": "stamina", "strength": "stamina",
    "positioning": "stamina",
}

ROLE_LIST = (
    "GK", "CB", "LCB", "RCB", "LB", "RB", "LWB", "RWB",
    "CDM", "CM", "LCM", "RCM", "CAM", "LAM", "RAM", "LM", "RM",
    "LW", "RW", "CF", "ST",
)

ROLE_TO_PRIMARY = {
    "GK": "GK",
    "CB": "DEF", "LCB": "DEF", "RCB": "DEF", "LB": "DEF", "RB": "DEF", "LWB": "DEF", "RWB": "DEF",
    "CDM": "MID", "CM": "MID", "LCM": "MID", "RCM": "MID", "CAM": "MID", "LAM": "MID", "RAM": "MID", "LM": "MID", "RM": "MID",
    "LW": "FWD", "RW": "FWD", "CF": "FWD", "ST": "FWD",
}

DEFAULT_OPPONENT_PLAYERS = [
    "Rohan", "Kabir", "Vikram", "Arjun", "Dev", "Nikhil", "Sameer", "Pranav", "Aditya", "Zain", "Varun",
]

VALID_FORMATIONS = (
    "3-2-3-1-1", "3-4-2-1", "4-2-3-1", "4-3-3", "4-4-2", "3-5-2", "5-3-2",
    "3-2-1-4", "5-2-2-1", "4-1-4-1", "4-4-2-diamond", "4-2-2-2", "3-4-1-2",
    "3-4-3", "4-3-2-1", "4-5-1", "5-4-1", "4-1-2-1-2", "3-3-3-1", "3-1-4-2",
)

# Official MSL 2027 Tournament Draw (matches index.html verbatim)
MSL2027_GROUPS = {
    "A": [{"slot": "A1", "name": "Intercity"}, {"slot": "A2", "name": "Cosmic"}, {"slot": "A3", "name": "Cobra"}],
    "B": [{"slot": "B1", "name": "Zenyx"}, {"slot": "B2", "name": "Mariners"}, {"slot": "B3", "name": "Unemployed"}],
    "C": [{"slot": "C1", "name": "Benzo", "isBenzo": True}, {"slot": "C2", "name": "Monks"}, {"slot": "C3", "name": "Jager"}],
    "D": [{"slot": "D1", "name": "Drakes"}, {"slot": "D2", "name": "Blitz"}, {"slot": "D3", "name": "Timber"}],
}

MSL2027_FIXTURES = [
    {"id": 1,  "group": "A", "s1": "A1", "s2": "A2", "t1": "Intercity", "t2": "Cosmic"},
    {"id": 2,  "group": "B", "s1": "B1", "s2": "B2", "t1": "Zenyx",     "t2": "Mariners"},
    {"id": 3,  "group": "C", "s1": "C1", "s2": "C2", "t1": "Benzo",     "t2": "Monks"},
    {"id": 4,  "group": "D", "s1": "D1", "s2": "D2", "t1": "Drakes",    "t2": "Blitz"},
    {"id": 5,  "group": "A", "s1": "A2", "s2": "A3", "t1": "Cosmic",    "t2": "Cobra"},
    {"id": 6,  "group": "B", "s1": "B2", "s2": "B3", "t1": "Mariners",  "t2": "Unemployed"},
    {"id": 7,  "group": "C", "s1": "C2", "s2": "C3", "t1": "Monks",     "t2": "Jager"},
    {"id": 8,  "group": "D", "s1": "D2", "s2": "D3", "t1": "Blitz",     "t2": "Timber"},
    {"id": 9,  "group": "A", "s1": "A1", "s2": "A3", "t1": "Intercity", "t2": "Cobra"},
    {"id": 10, "group": "B", "s1": "B1", "s2": "B3", "t1": "Zenyx",     "t2": "Unemployed"},
    {"id": 11, "group": "C", "s1": "C1", "s2": "C3", "t1": "Benzo",     "t2": "Jager"},
    {"id": 12, "group": "D", "s1": "D1", "s2": "D3", "t1": "Drakes",    "t2": "Timber"},
]

# Knockout pairing rules: (group_a, rank_a) vs (group_b, rank_b)
# SF1 = winner q1 vs winner q2 | SF2 = winner q3 vs winner q4
MSL2027_QF_RULES = {
    "q1": ("Match (i)",   ("A", 0), ("C", 1)),
    "q2": ("Match (ii)",  ("B", 0), ("D", 1)),
    "q3": ("Match (iii)", ("C", 0), ("A", 1)),
    "q4": ("Match (iv)",  ("D", 0), ("B", 1)),
}


def compute_msl2027_standings(board: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    t27 = board.get("tournament2027") if isinstance(board.get("tournament2027"), dict) else {}
    scores = t27.get("scores") if isinstance(t27.get("scores"), dict) else {}
    overrides = t27.get("tableOverrides") if isinstance(t27.get("tableOverrides"), dict) else {}

    out: dict[str, list[dict[str, Any]]] = {}
    for gk, group_teams in MSL2027_GROUPS.items():
        rows = [{**t, "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "gd": 0, "pts": 0} for t in group_teams]
        by_slot = {r["slot"]: r for r in rows}
        for m in MSL2027_FIXTURES:
            if m["group"] != gk:
                continue
            sc = scores.get(str(m["id"]))
            if not isinstance(sc, dict):
                continue
            s1, s2 = sc.get("s1"), sc.get("s2")
            if s1 in ("", None) or s2 in ("", None):
                continue
            try:
                g1, g2 = int(s1), int(s2)
            except (TypeError, ValueError):
                continue
            a, b = by_slot[m["s1"]], by_slot[m["s2"]]
            a["p"] += 1; b["p"] += 1
            a["gf"] += g1; a["ga"] += g2
            b["gf"] += g2; b["ga"] += g1
            if g1 > g2:
                a["w"] += 1; a["pts"] += 3; b["l"] += 1
            elif g2 > g1:
                b["w"] += 1; b["pts"] += 3; a["l"] += 1
            else:
                a["d"] += 1; b["d"] += 1; a["pts"] += 1; b["pts"] += 1
        for r in rows:
            r["gd"] = r["gf"] - r["ga"]
            ov = overrides.get(r["slot"])
            if isinstance(ov, dict):
                for k in ("p", "w", "d", "l", "gd", "pts"):
                    if ov.get(k) not in ("", None):
                        try:
                            r[k] = int(ov[k])
                        except (TypeError, ValueError):
                            pass
        rows.sort(key=lambda x: (-x["pts"], -x["gd"], -x["gf"], x["slot"]))
        out[gk] = rows
    return out


def _find_tournament_team(query: str) -> tuple[str, dict[str, Any]] | None:
    q = str(query or "").strip().lower()
    if not q:
        return None
    if "benzo" in q:
        return "C", MSL2027_GROUPS["C"][0]
    for gk, teams in MSL2027_GROUPS.items():
        for t in teams:
            if t["name"].lower() == q or q in t["name"].lower():
                return gk, t
    return None


def analyze_tournament_scenarios(board: dict[str, Any], team_query: str = "Benzo", group_filter: str = "") -> str:
    standings = compute_msl2027_standings(board)
    t27 = board.get("tournament2027") if isinstance(board.get("tournament2027"), dict) else {}
    scores = t27.get("scores") if isinstance(t27.get("scores"), dict) else {}
    ko_scores = t27.get("koScores") if isinstance(t27.get("koScores"), dict) else {}

    def group_names(gk: str) -> list[str]:
        return [t["name"] for t in MSL2027_GROUPS[gk]]

    def group_complete(gk: str) -> bool:
        return all(t["p"] >= 2 for t in standings[gk])

    # Specific group standings dump if asked
    gf = group_filter.strip().upper()
    if gf in ("A", "B", "C", "D"):
        rows = standings[gf]
        lines = [f"MSL 2027 — Group {gf} Standings ({'Complete' if group_complete(gf) else 'In Progress'}):"]
        for i, t in enumerate(rows, 1):
            gd_s = f"+{t['gd']}" if t["gd"] > 0 else str(t["gd"])
            lines.append(f"{i}. {t['name']} — P:{t['p']} W:{t['w']} D:{t['d']} L:{t['l']} GD:{gd_s} PTS:{t['pts']}")
        return "\n".join(lines)

    # Team-focused knockout path & qualification analysis
    match = _find_tournament_team(team_query or "Benzo")
    if not match:
        match = ("C", MSL2027_GROUPS["C"][0])
    grp, team = match
    t_name = team["name"]
    rows = standings[grp]
    t_row = next(r for r in rows if r["slot"] == team["slot"])
    rank_idx = next(i for i, r in enumerate(rows) if r["slot"] == team["slot"])

    # Determine QF cross-group pairings from MSL2027_QF_RULES
    # If team finishes 1st vs 2nd
    def find_qf_for(g: str, r_idx: int) -> tuple[str, str, int]:
        for qk, (q_label, side1, side2) in MSL2027_QF_RULES.items():
            if side1 == (g, r_idx):
                return q_label, side2[0], side2[1]
            if side2 == (g, r_idx):
                return q_label, side1[0], side1[1]
        return "", "", 0

    def sf_groups_for(q_label: str) -> tuple[str, str]:
        if q_label in ("Match (i)", "Match (ii)"):
            # SF1: other QF is ii (if i) or i (if ii)
            return ("B", "D") if q_label == "Match (i)" else ("A", "C")
        return ("D", "B") if q_label == "Match (iii)" else ("C", "A")

    q1_lbl, q1_og, q1_or = find_qf_for(grp, 0)
    q2_lbl, q2_og, q2_or = find_qf_for(grp, 1)
    sf1_g1, sf1_g2 = sf_groups_for(q1_lbl)
    sf2_g1, sf2_g2 = sf_groups_for(q2_lbl)
    all_sf_groups = sorted(set([sf1_g1, sf1_g2, sf2_g1, sf2_g2]))

    # Remaining group fixtures for this team
    rem = []
    for m in MSL2027_FIXTURES:
        if m["group"] == grp and team["slot"] in (m["s1"], m["s2"]):
            sc = scores.get(str(m["id"]))
            played = isinstance(sc, dict) and sc.get("s1") not in ("", None) and sc.get("s2") not in ("", None)
            if not played:
                opp_nm = m["t2"] if m["s1"] == team["slot"] else m["t1"]
                rem.append(opp_nm)

    max_pts = t_row["pts"] + len(rem) * 3
    lines = [
        f"MSL 2027 Knockout & Qualification Analysis — {t_name} (Group {grp}):",
        f"• Current Table: #{rank_idx + 1} in Group {grp} (P:{t_row['p']}, PTS:{t_row['pts']}, GD:{'+' if t_row['gd'] > 0 else ''}{t_row['gd']})",
        f"• Remaining Group Match(es): {', '.join(rem) if rem else 'None (group complete)'} (max possible PTS: {max_pts})",
    ]
    if group_complete(grp) and rank_idx <= 1:
        q_lbl, og, o_rank = find_qf_for(grp, rank_idx)
        opp_text = (
            standings[og][o_rank]["name"]
            if group_complete(og)
            else f"{'1st' if o_rank == 0 else '2nd'} of Group {og} ({', '.join(group_names(og))})"
        )
        lines.append(f"• CONFIRMED QF ({q_lbl}): vs {opp_text}")
    elif group_complete(grp) and rank_idx > 1:
        lines.append(f"• Status: Eliminated in Group {grp} (finished 3rd).")
    else:
        lines.append(f"• If 1st in Group {grp} ({q1_lbl}): QF vs {'1st' if q1_or == 0 else '2nd'} of Group {q1_og} ({', '.join(group_names(q1_og))})")
        lines.append(f"• If 2nd in Group {grp} ({q2_lbl}): QF vs {'1st' if q2_or == 0 else '2nd'} of Group {q2_og} ({', '.join(group_names(q2_og))})")
        lines.append(f"• Guaranteed QF Opponent Pool (Group {q1_og}): {', '.join(group_names(q1_og))}")

    sf_pool = [nm for gk in all_sf_groups for nm in group_names(gk)]
    lines.append(f"• Possible Semi-Final Opponents (Groups {' & '.join(all_sf_groups)}): {', '.join(sf_pool)}")
    other_in_grp = [t["name"] for t in MSL2027_GROUPS[grp] if t["slot"] != team["slot"]]
    lines.append(f"• Final: Any team from the opposite bracket — including a Group {grp} rematch ({' / '.join(other_in_grp)}).")

    if ko_scores:
        done = [k for k, v in ko_scores.items() if isinstance(v, dict) and v.get("s1") not in ("", None) and v.get("s2") not in ("", None)]
        if done:
            lines.append(f"• Knockout Results Entered: {', '.join(sorted(done))}")
    return "\n".join(lines)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def clamp_stat(value: Any, fallback: int = 70) -> int:
    try:
        return max(1, min(99, int(round(float(value)))))
    except (TypeError, ValueError):
        return fallback


def compute_ovr(row: dict[str, Any]) -> int:
    pos = str(row.get("pos") or row.get("primary_pos") or "MID").upper()
    schema = POSITION_STAT_SCHEMA.get(pos, POSITION_STAT_SCHEMA["MID"])
    total = 0.0
    for k in STAT_KEYS:
        total += clamp_stat(row.get(k), 70) * schema["weights"][k]
    return round(total)


def resolve_stat_key(stat_name: str, pos: str) -> str | None:
    s = re.sub(r"\s+", " ", str(stat_name or "").strip().lower())
    p = str(pos or "MID").upper()
    if s == "positioning":
        return "defending" if p == "GK" else "stamina"
    if s == "speed":
        return "stamina" if p == "GK" else "pace"
    return STAT_ALIAS_MAP.get(s)


# --------------- Pending destructive confirmations ---------------

_CONFIRM_LOCK = threading.Lock()
_PENDING_CONFIRMS: dict[str, dict[str, Any]] = {}
CONFIRM_TTL_SECONDS = 600


def create_pending_confirmation(user_id: int, tool: str, label: str, detail: str, args: dict[str, Any]) -> dict[str, Any]:
    cid = secrets.token_urlsafe(12)
    now = time.time()
    with _CONFIRM_LOCK:
        # Prune expired items
        expired = [k for k, v in _PENDING_CONFIRMS.items() if now - v["created_at"] > CONFIRM_TTL_SECONDS]
        for k in expired:
            _PENDING_CONFIRMS.pop(k, None)
        _PENDING_CONFIRMS[cid] = {
            "id": cid,
            "user_id": user_id,
            "tool": tool,
            "label": label,
            "detail": detail,
            "args": args,
            "created_at": now,
        }
    return {"id": cid, "tool": tool, "label": label, "detail": detail}


def pop_pending_confirmation(cid: str, user_id: int) -> dict[str, Any] | None:
    now = time.time()
    with _CONFIRM_LOCK:
        item = _PENDING_CONFIRMS.get(cid)
        if not item:
            return None
        if now - item["created_at"] > CONFIRM_TTL_SECONDS:
            _PENDING_CONFIRMS.pop(cid, None)
            return None
        if item["user_id"] != user_id:
            return None
        return _PENDING_CONFIRMS.pop(cid, None)


# --------------- DB context helpers ---------------

def load_players(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT * FROM players
        ORDER BY
            CASE primary_pos WHEN 'GK' THEN 0 WHEN 'DEF' THEN 1 WHEN 'MID' THEN 2 WHEN 'FWD' THEN 3 ELSE 4 END,
            full_name COLLATE NOCASE ASC
        """
    ).fetchall()
    out = []
    for r in rows:
        item = {
            "id": r["id"],
            "name": r["short_name"],
            "fullName": r["full_name"],
            "pos": r["primary_pos"],
            "specificRole": r["specific_role"] or r["primary_pos"],
            "secondaryPos": r["secondary_pos"] or "",
            "jerseyNumber": r["jersey_number"],
            "preferredFoot": r["preferred_foot"] or "Right",
            "pace": int(r["pace"]),
            "shooting": int(r["shooting"]),
            "passing": int(r["passing"]),
            "dribbling": int(r["dribbling"]),
            "defending": int(r["defending"]),
            "stamina": int(r["stamina"]),
            "notes": r["notes"] or "",
            "availability": (r["availability"] if "availability" in r.keys() else "FIT") or "FIT",
        }
        item["ovr"] = compute_ovr(item)
        out.append(item)
    return out


def load_board_state(conn: sqlite3.Connection) -> tuple[dict[str, Any], int]:
    row = conn.execute("SELECT payload_json, revision FROM board_state WHERE id = 1").fetchone()
    if not row:
        return {}, 0
    try:
        payload = json.loads(row["payload_json"]) if row["payload_json"] else {}
    except json.JSONDecodeError:
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    return payload, int(row["revision"] or 0)


def save_board_state(conn: sqlite3.Connection, payload: dict[str, Any], user: dict[str, Any], action: str) -> int:
    now_iso = utc_now_iso()
    encoded = json.dumps(payload, separators=(",", ":"))
    ai_name = f"{user['display_name']} (via AI)"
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
        (encoded, user["id"], ai_name, now_iso, action[:160]),
    )
    rev_row = conn.execute("SELECT revision FROM board_state WHERE id = 1").fetchone()
    rev = int(rev_row["revision"] or 1) if rev_row else 1
    return rev


def log_ai_edit(conn: sqlite3.Connection, user: dict[str, Any], action: str) -> None:
    """Activity logging disabled — Log tab stores login/auth events only."""
    return


def find_player_by_query(players: list[dict[str, Any]], query: str) -> dict[str, Any] | None:
    q = str(query or "").strip().lower()
    if not q:
        return None
    for p in players:
        if p["id"].lower() == q or p["name"].lower() == q or p["fullName"].lower() == q:
            return p
    for p in players:
        if q in p["name"].lower() or q in p["fullName"].lower():
            return p
    # Token overlap fallback
    q_tokens = set(re.findall(r"[a-z0-9]+", q))
    best = None
    best_score = 0
    for p in players:
        p_tokens = set(re.findall(r"[a-z0-9]+", f"{p['name']} {p['fullName']}".lower()))
        score = len(q_tokens & p_tokens)
        if score > best_score:
            best_score = score
            best = p
    return best if best_score > 0 else None


def ensure_opponents(board: dict[str, Any]) -> dict[str, Any]:
    opp = board.get("opponents")
    if not isinstance(opp, dict) or not isinstance(opp.get("teams"), list):
        opp = {"activeTeamId": "opp-monks", "teams": []}
        board["opponents"] = opp
    return opp


def find_opponent_team(board: dict[str, Any], team_query: str) -> dict[str, Any] | None:
    q = str(team_query or "").strip().lower()
    if not q:
        return None
    opp = ensure_opponents(board)
    for t in opp["teams"]:
        if str(t.get("name", "")).strip().lower() == q or str(t.get("id", "")).strip().lower() == q:
            return t
    for t in opp["teams"]:
        if q in str(t.get("name", "")).strip().lower():
            return t
    return None


# --------------- Suggestion engine (shared by built-in & Gemini) ---------------

def compute_best_xi(players: list[dict[str, Any]], formation: str = "3-2-3-1-1") -> dict[str, Any]:
    fit_players = [p for p in players if p["availability"] != "INJURED"]
    injured = [p["fullName"] for p in players if p["availability"] == "INJURED"]
    doubtful = [p["name"] for p in fit_players if p["availability"] == "DOUBTFUL"]

    def score_for_pos(p: dict[str, Any], target_pos: str) -> float:
        base = p["ovr"]
        if p["pos"] == target_pos:
            base += 12
        elif target_pos in p.get("secondaryPos", "").upper():
            base += 4
        else:
            base -= 10
        if p["availability"] == "DOUBTFUL":
            base -= 6
        return base

    # Basic line counts per popular formation
    line_counts = {"GK": 1, "DEF": 3, "MID": 6, "FWD": 1}
    if formation.startswith("4-3-3"):
        line_counts = {"GK": 1, "DEF": 4, "MID": 3, "FWD": 3}
    elif formation.startswith("4-4-2") or formation.startswith("4-2-2-2"):
        line_counts = {"GK": 1, "DEF": 4, "MID": 4, "FWD": 2}
    elif formation.startswith("4-2-3-1") or formation.startswith("4-1-4-1"):
        line_counts = {"GK": 1, "DEF": 4, "MID": 5, "FWD": 1}
    elif formation.startswith("3-5-2") or formation.startswith("3-4-1-2"):
        line_counts = {"GK": 1, "DEF": 3, "MID": 5, "FWD": 2}
    elif formation.startswith("5-3-2"):
        line_counts = {"GK": 1, "DEF": 5, "MID": 3, "FWD": 2}
    elif formation.startswith("5-2-2-1"):
        line_counts = {"GK": 1, "DEF": 5, "MID": 4, "FWD": 1}
    elif formation.startswith("3-2-1-4"):
        line_counts = {"GK": 1, "DEF": 3, "MID": 3, "FWD": 4}
    elif formation.startswith("3-4-2-1") or formation.startswith("3-4-3"):
        line_counts = {"GK": 1, "DEF": 3, "MID": 4, "FWD": 3}

    used: set[str] = set()
    picked: dict[str, list[dict[str, Any]]] = {}
    for pos in ("GK", "DEF", "MID", "FWD"):
        needed = line_counts[pos]
        pool = [p for p in fit_players if p["id"] not in used]
        pool.sort(key=lambda x: score_for_pos(x, pos), reverse=True)
        chosen = pool[:needed]
        picked[pos] = chosen
        for c in chosen:
            used.add(c["id"])

    bench = sorted([p for p in fit_players if p["id"] not in used], key=lambda x: x["ovr"], reverse=True)
    return {
        "formation": formation,
        "xi": picked,
        "bench": bench,
        "injured": injured,
        "doubtful": doubtful,
    }


def format_best_xi_text(rec: dict[str, Any], opponent: dict[str, Any] | None = None) -> str:
    lines = [f"Recommended Best XI ({rec['formation']}):"]
    for pos in ("GK", "DEF", "MID", "FWD"):
        names = ", ".join(
            f"{p['name']} ({p['ovr']}{', D' if p['availability'] == 'DOUBTFUL' else ''})"
            for p in rec["xi"][pos]
        )
        lines.append(f"- {pos}: {names or '—'}")
    if rec["bench"]:
        lines.append("Top Bench: " + ", ".join(f"{p['name']} ({p['pos']} {p['ovr']})" for p in rec["bench"][:5]))
    if rec["injured"]:
        lines.append("Excluded (Injured): " + ", ".join(rec["injured"]))
    if rec["doubtful"]:
        lines.append("Monitor (Doubtful): " + ", ".join(rec["doubtful"]))
    if opponent:
        notes = str(opponent.get("notes") or "").strip()
        opp_form = opponent.get("formation", "4-4-2")
        lines.append(f"\nVs {opponent.get('name')} ({opp_form}):")
        if notes:
            lines.append(f"Scouting note: {notes}")
        else:
            lines.append(f"No scouting notes saved for {opponent.get('name')} yet. Tell me what you observe about them and I'll store it!")
    return "\n".join(lines)


def build_tactical_summary(players: list[dict[str, Any]], board: dict[str, Any], opponent_name: str = "") -> str:
    active_form = board.get("activeFormationId", "3-2-3-1-1")
    injured = [p["name"] for p in players if p["availability"] == "INJURED"]
    doubtful = [p["name"] for p in players if p["availability"] == "DOUBTFUL"]
    by_pos: dict[str, list[int]] = {"GK": [], "DEF": [], "MID": [], "FWD": []}
    for p in players:
        if p["availability"] != "INJURED":
            by_pos.setdefault(p["pos"], []).append(p["ovr"])
    avgs = {k: (round(sum(v) / len(v), 1) if v else 0) for k, v in by_pos.items()}
    weakest = min(("DEF", "MID", "FWD"), key=lambda k: avgs.get(k, 0))
    strongest = max(("DEF", "MID", "FWD"), key=lambda k: avgs.get(k, 0))

    lines = [
        f"Tactical Overview (Current Shape: {active_form}):",
        f"- Unit Avg OVR: GK {avgs['GK']} | DEF {avgs['DEF']} | MID {avgs['MID']} | FWD {avgs['FWD']}",
        f"- Strongest Unit: {strongest} ({avgs[strongest]}) • Focus Area: {weakest} ({avgs[weakest]})",
    ]
    if injured:
        lines.append(f"- Injured ({len(injured)}): {', '.join(injured)}")
    if doubtful:
        lines.append(f"- Doubtful ({len(doubtful)}): {', '.join(doubtful)}")
    if not injured and not doubtful:
        lines.append("- Squad Fitness: All 20 players marked FIT.")

    top3 = sorted([p for p in players if p["availability"] != "INJURED"], key=lambda x: x["ovr"], reverse=True)[:3]
    lines.append("- Key In-Form Players: " + ", ".join(f"{p['name']} ({p['pos']} {p['ovr']})" for p in top3))

    if opponent_name:
        opp = find_opponent_team(board, opponent_name)
        if opp:
            opp_notes = str(opp.get("notes") or "").strip()
            lines.append(f"- Matchup vs {opp['name']} ({opp.get('formation', '4-4-2')}): {opp_notes or 'No notes saved yet.'}")
    return "\n".join(lines)


# --------------- Tool executor ---------------

def execute_tool(
    tool_name: str,
    args: dict[str, Any],
    conn: sqlite3.Connection,
    user: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Executes a single tool call.
    Returns (tool_result_for_llm, ui_effects_dict).
    Destructive tools return a pendingConfirmation effect without mutating DB!
    """
    effects: dict[str, Any] = {
        "actions": [],
        "refreshPlayers": False,
        "refreshBoard": False,
        "refreshLog": False,
        "refreshArchive": False,
        "syncSheet": False,
        "boardCommands": [],
        "pendingConfirmation": None,
    }
    players = load_players(conn)
    board, _ = load_board_state(conn)

    if tool_name == "analyze_tournament":
        team_q = str(args.get("team") or "Benzo")
        group_f = str(args.get("group") or "")
        text = analyze_tournament_scenarios(board, team_query=team_q, group_filter=group_f)
        return {"ok": True, "text": text}, effects

    if tool_name == "sync_sheet":
        effects["syncSheet"] = True
        effects["refreshPlayers"] = True
        effects["refreshLog"] = True
        return {"ok": True, "status": "Google Sheet sync scheduled immediately."}, effects

    if tool_name == "apply_best_xi":
        form = str(args.get("formation") or board.get("activeFormationId") or "3-2-3-1-1")
        if form not in VALID_FORMATIONS:
            form = next((f for f in VALID_FORMATIONS if f.startswith(form)), board.get("activeFormationId") or "3-2-3-1-1")
        opp = find_opponent_team(board, str(args.get("opponent") or "")) if args.get("opponent") else None
        rec = compute_best_xi(players, form)
        ordered_ids = [
            p["id"]
            for pos in ("GK", "DEF", "MID", "FWD")
            for p in rec["xi"][pos]
        ]
        effects["boardCommands"].append({
            "type": "applyLineup",
            "formationId": form,
            "playerIds": ordered_ids,
        })
        action_msg = f"Applied Best XI on pitch ({form})"
        effects["actions"].append(action_msg)
        text = "Applied Best XI directly to your pitch!\n\n" + format_best_xi_text(rec, opp)
        return {"ok": True, "text": text, "formation": form, "playerIds": ordered_ids}, effects

    if tool_name == "generate_match_plan":
        opp = find_opponent_team(board, str(args.get("opponent") or "")) if args.get("opponent") else None
        form = str(args.get("formation") or board.get("activeFormationId") or "3-2-3-1-1")
        save_to_notes = bool(args.get("saveToNotes", True))
        rec = compute_best_xi(players, form)
        by_pos = {"GK": [], "DEF": [], "MID": [], "FWD": []}
        for p in players:
            if p["availability"] != "INJURED":
                by_pos.setdefault(p["pos"], []).append(p["ovr"])
        avgs = {k: (round(sum(v) / len(v), 1) if v else 0) for k, v in by_pos.items()}
        strongest = max(("DEF", "MID", "FWD"), key=lambda k: avgs[k])
        weakest = min(("DEF", "MID", "FWD"), key=lambda k: avgs[k])

        opp_title = opp["name"] if opp else "Next Match"
        opp_form = opp.get("formation", "4-4-2") if opp else "Balanced"
        opp_notes = str(opp.get("notes") or "").strip() if opp else ""
        bench_subs = ", ".join(f"{p['name']} ({p['pos']} {p['ovr']})" for p in rec["bench"][:3]) or "Rotate fresh legs"
        xi_summary = " | ".join(
            f"{pos}: " + ", ".join(p["name"] for p in rec["xi"][pos])
            for pos in ("GK", "DEF", "MID", "FWD")
        )
        plan_lines = [
            f"MATCH PLAN — vs {opp_title} ({opp_form})",
            f"• Recommended Shape: {form}",
            f"• Best XI: {xi_summary}",
            f"• Pressing Trigger: Push highest through our strongest line ({strongest}, avg {avgs[strongest]} OVR) and keep {weakest} ({avgs[weakest]} OVR) compact out of possession.",
            f"• Key Focus: {opp_notes if opp_notes else 'Stay compact centrally, win second balls, and test their fullbacks early.'}",
            f"• Impact Subs (60'+): {bench_subs}",
        ]
        if rec["injured"]:
            plan_lines.append("• Unavailable (Injured): " + ", ".join(rec["injured"]))
        if rec["doubtful"]:
            plan_lines.append("• Fitness Check (Doubtful): " + ", ".join(rec["doubtful"]))
        plan_text = "\n".join(plan_lines)

        if save_to_notes:
            notes_map = board.setdefault("notesByFormation", {})
            prev = str(notes_map.get(form) or "").strip()
            notes_map[form] = (plan_text if not prev else f"{prev}\n\n{plan_text}")[:1800]
            action_msg = f"Saved match plan vs {opp_title} to Matchday Notes ({form})"
            save_board_state(conn, board, user, action_msg)
            effects["actions"].append(action_msg)
            effects["refreshBoard"] = True
            effects["refreshLog"] = True
        return {"ok": True, "text": plan_text}, effects

    if tool_name == "update_opponent_board":
        team = find_opponent_team(board, str(args.get("team") or ""))
        if not team:
            return {"error": f"Opponent team '{args.get('team')}' not found."}, effects
        valid_opp_forms = ("4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "5-3-2", "4-1-4-1", "4-5-1")
        changes: list[str] = []
        if args.get("formation"):
            fm = str(args["formation"]).strip()
            if fm in valid_opp_forms:
                team["formation"] = fm
                team["customCoords"] = {}
                changes.append(f"formation={fm}")
            else:
                return {"error": f"Opponent formation must be one of: {', '.join(valid_opp_forms)}"}, effects
        if args.get("swapPlayer1") and args.get("swapPlayer2"):
            q1 = str(args["swapPlayer1"]).strip().lower()
            q2 = str(args["swapPlayer2"]).strip().lower()
            plist = team.get("players") or []
            i1 = next((i for i, n in enumerate(plist) if q1 in str(n).lower()), None)
            i2 = next((i for i, n in enumerate(plist) if q2 in str(n).lower()), None)
            if i1 is None or i2 is None or i1 == i2:
                return {"error": f"Could not find two distinct players in {team['name']} to swap."}, effects
            plist[i1], plist[i2] = plist[i2], plist[i1]
            changes.append(f"swapped {plist[i2]} ↔ {plist[i1]}")
        if not changes:
            return {"error": "Provide a formation or two player names to swap."}, effects
        opp = ensure_opponents(board)
        opp["activeTeamId"] = team["id"]
        action_msg = f"Updated {team['name']} board: {', '.join(changes)}"
        save_board_state(conn, board, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshBoard"] = True
        effects["refreshLog"] = True
        return {"ok": True, "summary": action_msg}, effects

    if tool_name == "add_archive_match":
        season = str(args.get("season") or "2026").strip()
        if season not in ("2025", "2026"):
            return {"error": "Season must be 2025 or 2026."}, effects
        opponent = str(args.get("opponent") or "").strip()[:60]
        if not opponent:
            return {"error": "Opponent name is required."}, effects
        try:
            bf_score = max(0, min(99, int(args.get("bfScore", 0))))
            opp_score = max(0, min(99, int(args.get("oppScore", 0))))
        except (TypeError, ValueError):
            return {"error": "Scores must be numbers between 0 and 99."}, effects
        row = conn.execute("SELECT payload_json FROM season_archive WHERE season = ?", (season,)).fetchone()
        payload = json.loads(row["payload_json"]) if row and row["payload_json"] else {"summary": "", "photos": [], "matches": [], "squad": []}
        matches = payload.setdefault("matches", [])
        match_obj = {
            "id": f"{int(time.time() * 1000)}-{secrets.token_hex(2)}",
            "opponent": opponent,
            "bfScore": bf_score,
            "oppScore": opp_score,
            "round": str(args.get("round") or "").strip()[:40],
            "date": str(args.get("date") or "").strip()[:30],
            "scorers": str(args.get("scorers") or "").strip()[:120],
        }
        matches.insert(0, match_obj)
        now_iso = utc_now_iso()
        ai_name = f"{user['display_name']} (via AI)"
        if row:
            conn.execute(
                "UPDATE season_archive SET payload_json = ?, updated_by = ?, updated_at = ? WHERE season = ?",
                (json.dumps(payload, separators=(",", ":")), ai_name, now_iso, season),
            )
        else:
            conn.execute(
                "INSERT INTO season_archive (season, payload_json, updated_by, updated_at) VALUES (?, ?, ?, ?)",
                (season, json.dumps(payload, separators=(",", ":")), ai_name, now_iso),
            )
        action_msg = f"Added MSL {season} result: BF {bf_score}-{opp_score} {opponent}"
        log_ai_edit(conn, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshArchive"] = True
        effects["refreshLog"] = True
        return {"ok": True, "summary": action_msg}, effects

    if tool_name == "delete_archive_match":
        season = str(args.get("season") or "2026").strip()
        opponent = str(args.get("opponent") or "").strip().lower()
        if season not in ("2025", "2026") or not opponent:
            return {"error": "Provide season (2025 or 2026) and opponent name."}, effects
        row = conn.execute("SELECT payload_json FROM season_archive WHERE season = ?", (season,)).fetchone()
        if not row or not row["payload_json"]:
            return {"error": f"No archive data found for MSL {season}."}, effects
        payload = json.loads(row["payload_json"])
        matches = payload.get("matches") or []
        found = next((m for m in matches if opponent in str(m.get("opponent", "")).lower()), None)
        if not found:
            return {"error": f"No match vs '{args.get('opponent')}' found in MSL {season}."}, effects
        label = f"Delete MSL {season} match: BF {found.get('bfScore', 0)}-{found.get('oppScore', 0)} {found.get('opponent')}"
        conf = create_pending_confirmation(
            user["id"],
            "delete_archive_match",
            label,
            "This permanently removes this match scoreline from the season archive.",
            {"season": season, "matchId": found.get("id"), "opponent": found.get("opponent"), "bfScore": found.get("bfScore", 0), "oppScore": found.get("oppScore", 0)},
        )
        effects["pendingConfirmation"] = conf
        return {"needsConfirmation": True, "message": label}, effects

    if tool_name == "compare_players":
        p1 = find_player_by_query(players, str(args.get("player1") or ""))
        p2 = find_player_by_query(players, str(args.get("player2") or ""))
        if not p1 or not p2 or p1["id"] == p2["id"]:
            return {"error": "Could not match two distinct players to compare."}, effects
        lines = [
            f"Comparison: {p1['name']} vs {p2['name']}",
            f"• Position / Role: {p1['pos']} ({p1['specificRole']}) vs {p2['pos']} ({p2['specificRole']})",
            f"• Overall (OVR): {p1['ovr']} vs {p2['ovr']}  → Edge: {p1['name'] if p1['ovr'] > p2['ovr'] else p2['name'] if p2['ovr'] > p1['ovr'] else 'Tie'}",
            f"• Availability: {p1['availability']} vs {p2['availability']}",
            f"• Foot: {p1['preferredFoot']} vs {p2['preferredFoot']}",
        ]
        if p1["pos"] == p2["pos"]:
            labels = POSITION_STAT_SCHEMA[p1["pos"]]["labels"]
            lines.append(f"\n{p1['pos']} Ratings:")
            for k in STAT_KEYS:
                v1, v2 = p1[k], p2[k]
                edge = p1["name"] if v1 > v2 else p2["name"] if v2 > v1 else "Tie"
                lines.append(f"  - {labels[k]}: {v1} vs {v2} ({edge})")
        else:
            l1 = POSITION_STAT_SCHEMA[p1["pos"]]["labels"]
            l2 = POSITION_STAT_SCHEMA[p2["pos"]]["labels"]
            lines.append(f"\n{p1['name']} ({p1['pos']}): " + ", ".join(f"{l1[k]} {p1[k]}" for k in STAT_KEYS))
            lines.append(f"{p2['name']} ({p2['pos']}): " + ", ".join(f"{l2[k]} {p2[k]}" for k in STAT_KEYS))
        return {"ok": True, "text": "\n".join(lines)}, effects

    if tool_name == "bulk_update_players":
        now_iso = utc_now_iso()
        ai_name = f"{user['display_name']} (via AI)"
        if args.get("availability"):
            av = str(args["availability"]).strip().upper()
            if av not in ("FIT", "INJURED", "DOUBTFUL"):
                return {"error": "Availability must be FIT, DOUBTFUL, or INJURED."}, effects
            except_raw = args.get("exceptPlayers") or []
            if isinstance(except_raw, str):
                except_raw = [x.strip() for x in re.split(r"[,&]|\band\b", except_raw) if x.strip()]
            excluded_ids = set()
            for q in except_raw:
                mp = find_player_by_query(players, q)
                if mp:
                    excluded_ids.add(mp["id"])
            pos_filter = str(args.get("position") or "").strip().upper()
            if pos_filter == "ATK":
                pos_filter = "FWD"
            targets = [
                p for p in players
                if p["id"] not in excluded_ids and (not pos_filter or pos_filter == "ALL" or p["pos"] == pos_filter)
            ]
            if not targets:
                return {"error": "No matching players to update."}, effects
            for t in targets:
                conn.execute(
                    "UPDATE players SET availability = ?, updated_by = ?, updated_at = ? WHERE id = ?",
                    (av, ai_name, now_iso, t["id"]),
                )
            excl_names = [p["name"] for p in players if p["id"] in excluded_ids]
            action_msg = f"Marked {len(targets)} players {av}" + (f" (except {', '.join(excl_names)})" if excl_names else "")
            log_ai_edit(conn, user, action_msg)
            effects["actions"].append(action_msg)
            effects["refreshPlayers"] = True
            effects["refreshLog"] = True
            return {"ok": True, "summary": action_msg}, effects

        if args.get("stat") and args.get("delta") is not None:
            pos_filter = str(args.get("position") or "ALL").strip().upper()
            if pos_filter == "ATK":
                pos_filter = "FWD"
            try:
                delta = max(-25, min(25, int(args["delta"])))
            except (TypeError, ValueError):
                return {"error": "Delta must be an integer between -25 and 25."}, effects
            stat_name = str(args["stat"])
            targets = [p for p in players if pos_filter == "ALL" or p["pos"] == pos_filter]
            if not targets:
                return {"error": "No players matched that position."}, effects
            updated = 0
            for t in targets:
                col = resolve_stat_key(stat_name, t["pos"])
                if not col:
                    continue
                new_val = clamp_stat(t[col] + delta, t[col])
                conn.execute(
                    f"UPDATE players SET {col} = ?, updated_by = ?, updated_at = ? WHERE id = ?",
                    (new_val, ai_name, now_iso, t["id"]),
                )
                updated += 1
            sign = "+" if delta >= 0 else ""
            group_label = "all players" if pos_filter == "ALL" else f"all {pos_filter}s"
            action_msg = f"Adjusted {stat_name} by {sign}{delta} for {group_label} ({updated} updated)"
            log_ai_edit(conn, user, action_msg)
            effects["actions"].append(action_msg)
            effects["refreshPlayers"] = True
            effects["refreshLog"] = True
            return {"ok": True, "summary": action_msg}, effects

        return {"error": "Specify availability or stat+delta for bulk update."}, effects

    if tool_name == "query_data":
        topic = str(args.get("topic") or "summary").lower()
        if topic in ("injured", "doubtful", "availability", "fitness"):
            inj = [p["fullName"] for p in players if p["availability"] == "INJURED"]
            dbt = [p["fullName"] for p in players if p["availability"] == "DOUBTFUL"]
            return {"injured": inj, "doubtful": dbt, "fitCount": len(players) - len(inj) - len(dbt)}, effects
        if topic in ("opponents", "opponent"):
            opp = ensure_opponents(board)
            return {
                "opponents": [
                    {"name": t.get("name"), "formation": t.get("formation", "4-4-2"), "players": len(t.get("players", [])), "notes": t.get("notes", "")}
                    for t in opp["teams"]
                ]
            }, effects
        if topic in ("presets", "preset"):
            return {"presets": [p.get("name") for p in board.get("presets", []) if isinstance(p, dict)]}, effects
        if topic in ("log", "history", "edits"):
            rows = conn.execute("SELECT username, action, created_at FROM edit_log ORDER BY id DESC LIMIT 10").fetchall()
            return {"recentEdits": [{"user": r["username"], "action": r["action"], "at": r["created_at"]} for r in rows]}, effects
        # default: summary
        top = sorted(players, key=lambda x: x["ovr"], reverse=True)[:5]
        return {
            "activeFormation": board.get("activeFormationId", "3-2-3-1-1"),
            "totalPlayers": len(players),
            "fit": sum(1 for p in players if p["availability"] == "FIT"),
            "doubtful": [p["name"] for p in players if p["availability"] == "DOUBTFUL"],
            "injured": [p["name"] for p in players if p["availability"] == "INJURED"],
            "topRated": [{"name": p["name"], "pos": p["pos"], "ovr": p["ovr"]} for p in top],
            "opponents": [t.get("name") for t in ensure_opponents(board)["teams"]],
            "presets": [p.get("name") for p in board.get("presets", []) if isinstance(p, dict)],
        }, effects

    if tool_name == "suggest_lineup":
        form = str(args.get("formation") or board.get("activeFormationId") or "3-2-3-1-1")
        opp = find_opponent_team(board, str(args.get("opponent") or "")) if args.get("opponent") else None
        rec = compute_best_xi(players, form)
        text = format_best_xi_text(rec, opp)
        return {"text": text, "formation": form}, effects

    if tool_name == "suggest_tactics":
        opp_name = str(args.get("opponent") or "")
        text = build_tactical_summary(players, board, opp_name)
        return {"text": text}, effects

    if tool_name == "update_player":
        player = find_player_by_query(players, str(args.get("player") or ""))
        if not player:
            return {"error": f"Player '{args.get('player')}' not found."}, effects

        updates: dict[str, Any] = {}
        changed_labels: list[str] = []

        if args.get("availability"):
            av = str(args["availability"]).strip().upper()
            if av in ("FIT", "INJURED", "DOUBTFUL"):
                updates["availability"] = av
                changed_labels.append(f"availability={av}")

        if args.get("specificRole"):
            role = str(args["specificRole"]).strip().upper()
            if role in ROLE_LIST:
                updates["specific_role"] = role
                updates["primary_pos"] = ROLE_TO_PRIMARY.get(role, player["pos"])
                changed_labels.append(f"role={role}")

        if args.get("jerseyNumber") is not None:
            try:
                jn = int(args["jerseyNumber"])
                if 1 <= jn <= 99:
                    updates["jersey_number"] = jn
                    changed_labels.append(f"#{jn}")
            except (TypeError, ValueError):
                pass

        if args.get("preferredFoot"):
            foot = str(args["preferredFoot"]).strip().capitalize()
            if foot in ("Right", "Left", "Both"):
                updates["preferred_foot"] = foot
                changed_labels.append(f"foot={foot}")

        if args.get("notes") is not None:
            mode = str(args.get("notesMode") or "append").lower()
            new_note = str(args["notes"]).strip()[:400]
            if mode == "replace":
                updates["notes"] = new_note
            else:
                prev = player["notes"].strip()
                updates["notes"] = (f"{prev}\n{new_note}".strip() if prev else new_note)[:400]
            changed_labels.append("notes updated")

        stat_updates = args.get("stats")
        if isinstance(stat_updates, dict):
            eff_pos = updates.get("primary_pos", player["pos"])
            for k, v in stat_updates.items():
                col = resolve_stat_key(k, eff_pos)
                if col:
                    val = clamp_stat(v, player[col])
                    updates[col] = val
                    lbl = POSITION_STAT_SCHEMA.get(eff_pos, POSITION_STAT_SCHEMA["MID"])["labels"][col]
                    changed_labels.append(f"{lbl}={val}")

        if not updates:
            return {"error": "No valid player fields provided to update."}, effects

        now_iso = utc_now_iso()
        ai_name = f"{user['display_name']} (via AI)"
        set_parts = [f"{col} = ?" for col in updates.keys()]
        set_parts.extend(["updated_by = ?", "updated_at = ?"])
        params = list(updates.values()) + [ai_name, now_iso, player["id"]]
        conn.execute(f"UPDATE players SET {', '.join(set_parts)} WHERE id = ?", params)
        action_msg = f"Updated {player['name']}: {', '.join(changed_labels)}"
        log_ai_edit(conn, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshPlayers"] = True
        effects["refreshLog"] = True
        return {"ok": True, "player": player["fullName"], "summary": action_msg}, effects

    if tool_name == "add_opponent_team":
        name = str(args.get("name") or "").strip()[:36]
        if not name:
            return {"error": "Opponent team name is required."}, effects
        if find_opponent_team(board, name):
            return {"error": f"Opponent team '{name}' already exists."}, effects
        opp = ensure_opponents(board)
        team_id = f"opp-{int(time.time() * 1000)}"
        formation = str(args.get("formation") or "4-4-2")
        notes = str(args.get("notes") or "").strip()[:600]
        opp["teams"].append({
            "id": team_id,
            "name": name,
            "formation": formation,
            "players": list(DEFAULT_OPPONENT_PLAYERS),
            "customCoords": {},
            "notes": notes,
        })
        opp["activeTeamId"] = team_id
        action_msg = f"Added opponent team: {name}"
        save_board_state(conn, board, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshBoard"] = True
        effects["refreshLog"] = True
        return {"ok": True, "summary": action_msg}, effects

    if tool_name == "update_opponent_notes":
        team = find_opponent_team(board, str(args.get("team") or ""))
        if not team:
            return {"error": f"Opponent team '{args.get('team')}' not found."}, effects
        note = str(args.get("note") or "").strip()[:600]
        if not note:
            return {"error": "Note text cannot be empty."}, effects
        mode = str(args.get("mode") or "append").lower()
        prev = str(team.get("notes") or "").strip()
        team["notes"] = (note if mode == "replace" or not prev else f"{prev}\n{note}")[:1000]
        action_msg = f"Updated scouting notes ({team['name']})"
        save_board_state(conn, board, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshBoard"] = True
        effects["refreshLog"] = True
        return {"ok": True, "summary": action_msg}, effects

    if tool_name == "update_formation_notes":
        form = str(args.get("formation") or board.get("activeFormationId") or "3-2-3-1-1")
        note = str(args.get("note") or "").strip()[:600]
        if not note:
            return {"error": "Note text cannot be empty."}, effects
        notes_map = board.setdefault("notesByFormation", {})
        mode = str(args.get("mode") or "append").lower()
        prev = str(notes_map.get(form) or "").strip()
        notes_map[form] = (note if mode == "replace" or not prev else f"{prev}\n{note}")[:1000]
        action_msg = f"Updated coach note ({form})"
        save_board_state(conn, board, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshBoard"] = True
        effects["refreshLog"] = True
        return {"ok": True, "summary": action_msg}, effects

    if tool_name == "save_preset":
        name = str(args.get("name") or "").strip()[:40]
        if not name:
            return {"error": "Preset name is required."}, effects
        presets = board.setdefault("presets", [])
        if not isinstance(presets, list):
            presets = []
            board["presets"] = presets
        snap = {
            "id": f"preset-{int(time.time() * 1000)}",
            "name": name,
            "formationId": board.get("activeFormationId", "3-2-3-1-1"),
            "startingSlots": board.get("startingSlots", {}),
            "substitutes": board.get("substitutes", []),
            "customCoords": board.get("customCoords", {}),
            "savedAt": utc_now_iso(),
        }
        presets.insert(0, snap)
        action_msg = f"Saved preset: {name}"
        save_board_state(conn, board, user, action_msg)
        effects["actions"].append(action_msg)
        effects["refreshBoard"] = True
        effects["refreshLog"] = True
        return {"ok": True, "summary": action_msg}, effects

    if tool_name == "switch_formation":
        form = str(args.get("formation") or "").strip()
        if not form:
            return {"error": "Formation ID is required."}, effects
        effects["boardCommands"].append({"type": "switchFormation", "formationId": form})
        effects["actions"].append(f"Switched formation to {form}")
        return {"ok": True, "formation": form}, effects

    if tool_name == "switch_phase":
        phase = str(args.get("phase") or "").strip().lower()
        if phase not in ("attacking", "normal", "defensive"):
            return {"error": "Phase must be attacking, normal, or defensive."}, effects
        effects["boardCommands"].append({"type": "switchPhase", "phase": phase})
        effects["actions"].append(f"Switched match phase to {phase.title()}")
        return {"ok": True, "phase": phase}, effects

    if tool_name == "swap_players":
        p1 = find_player_by_query(players, str(args.get("player1") or ""))
        p2 = find_player_by_query(players, str(args.get("player2") or ""))
        if not p1 or not p2 or p1["id"] == p2["id"]:
            return {"error": "Could not match two distinct players to swap."}, effects
        effects["boardCommands"].append({"type": "swapPlayers", "player1Id": p1["id"], "player2Id": p2["id"]})
        effects["actions"].append(f"Swapped {p1['name']} ↔ {p2['name']}")
        return {"ok": True, "summary": f"Swapped {p1['name']} and {p2['name']}"}, effects

    # ---- Destructive tools: ALWAYS ask for explicit user confirmation ----

    if tool_name == "delete_opponent_team":
        team = find_opponent_team(board, str(args.get("team") or ""))
        if not team:
            return {"error": f"Opponent team '{args.get('team')}' not found."}, effects
        opp = ensure_opponents(board)
        if len(opp["teams"]) <= 1:
            return {"error": "Cannot delete the last remaining opponent team."}, effects
        conf = create_pending_confirmation(
            user["id"],
            "delete_opponent_team",
            f"Delete opponent team \"{team['name']}\"",
            f"This removes {team['name']} ({len(team.get('players', []))} players) and its scouting notes.",
            {"teamId": team["id"], "teamName": team["name"]},
        )
        effects["pendingConfirmation"] = conf
        return {"needsConfirmation": True, "message": conf["label"]}, effects

    if tool_name == "delete_preset":
        target = str(args.get("name") or "").strip().lower()
        presets = [p for p in board.get("presets", []) if isinstance(p, dict)]
        match = next((p for p in presets if str(p.get("name", "")).strip().lower() == target or target in str(p.get("name", "")).strip().lower()), None)
        if not match:
            return {"error": f"Preset '{args.get('name')}' not found."}, effects
        conf = create_pending_confirmation(
            user["id"],
            "delete_preset",
            f"Delete preset \"{match['name']}\"",
            "This permanently removes this saved tactical preset.",
            {"presetId": match.get("id"), "presetName": match.get("name")},
        )
        effects["pendingConfirmation"] = conf
        return {"needsConfirmation": True, "message": conf["label"]}, effects

    if tool_name == "clear_opponent_notes":
        team = find_opponent_team(board, str(args.get("team") or ""))
        if not team:
            return {"error": f"Opponent team '{args.get('team')}' not found."}, effects
        conf = create_pending_confirmation(
            user["id"],
            "clear_opponent_notes",
            f"Clear scouting notes for \"{team['name']}\"",
            "This erases all saved scouting notes for this opponent.",
            {"teamId": team["id"], "teamName": team["name"]},
        )
        effects["pendingConfirmation"] = conf
        return {"needsConfirmation": True, "message": conf["label"]}, effects

    if tool_name == "clear_player_notes":
        player = find_player_by_query(players, str(args.get("player") or ""))
        if not player:
            return {"error": f"Player '{args.get('player')}' not found."}, effects
        conf = create_pending_confirmation(
            user["id"],
            "clear_player_notes",
            f"Clear notes for {player['fullName']}",
            "This erases this player's saved scouting/role notes.",
            {"playerId": player["id"], "playerName": player["name"]},
        )
        effects["pendingConfirmation"] = conf
        return {"needsConfirmation": True, "message": conf["label"]}, effects

    if tool_name == "calendar_list":
        cal = board.setdefault("calendar", {"events": [], "fixtureSchedule": {}})
        lines = []
        for ev in (cal.get("events") or []):
            if isinstance(ev, dict) and ev.get("date"):
                lines.append(f"{ev['date']} {ev.get('time', '')} | {str(ev.get('type', 'event')).upper()} | {ev.get('title', '')}")
        for fx in MSL2027_FIXTURES:
            sch = (cal.get("fixtureSchedule") or {}).get(str(fx["id"]))
            if isinstance(sch, dict) and sch.get("date"):
                lines.append(f"{sch['date']} {sch.get('time', '')} | FIXTURE | {fx['t1']} vs {fx['t2']}")
        lines.sort()
        return {"events": lines}, effects

    if tool_name == "calendar_add":
        cal = board.setdefault("calendar", {"events": [], "fixtureSchedule": {}})
        cal.setdefault("events", [])
        ev_type = str(args.get("type") or "event").lower().strip()
        if ev_type not in ("match", "practice", "event"):
            ev_type = "event"
        title = str(args.get("title") or "").strip()[:90]
        date = str(args.get("date") or "").strip()[:10]
        if not title or not re.match(r"^\d{4}-\d{2}-\d{2}$", date):
            return {"error": "Provide a title and valid YYYY-MM-DD date."}, effects
        ev = {
            "id": f"cal-{int(time.time() * 1000)}-{secrets.token_hex(2)}",
            "type": ev_type,
            "title": title,
            "date": date,
            "time": str(args.get("time") or "").strip()[:5],
            "venue": str(args.get("venue") or "").strip()[:80],
            "notes": str(args.get("notes") or "").strip()[:600],
        }
        cal["events"].append(ev)
        msg = f"Added {ev_type}: {title} on {date}"
        save_board_state(conn, board, user, msg)
        effects["actions"].append(msg)
        effects["refreshBoard"] = True
        return {"ok": True, "event": ev}, effects

    if tool_name == "calendar_update":
        cal = board.setdefault("calendar", {"events": [], "fixtureSchedule": {}})
        q = str(args.get("matchTitle") or "").strip().lower()
        target = next((e for e in (cal.get("events") or []) if q and (q == str(e.get("id", "")).lower() or q in str(e.get("title", "")).lower())), None)
        if not target:
            return {"error": f"Event matching '{args.get('matchTitle')}' not found."}, effects
        if args.get("title"):
            target["title"] = str(args["title"]).strip()[:90]
        if args.get("type") in ("match", "practice", "event"):
            target["type"] = args["type"]
        if args.get("date") and re.match(r"^\d{4}-\d{2}-\d{2}$", str(args["date"]).strip()):
            target["date"] = str(args["date"]).strip()
        if args.get("time") is not None:
            target["time"] = str(args["time"]).strip()[:5]
        if args.get("venue") is not None:
            target["venue"] = str(args["venue"]).strip()[:80]
        if args.get("notes") is not None:
            target["notes"] = str(args["notes"]).strip()[:600]
        msg = f"Updated calendar: {target['title']} ({target['date']})"
        save_board_state(conn, board, user, msg)
        effects["actions"].append(msg)
        effects["refreshBoard"] = True
        return {"ok": True, "event": target}, effects

    if tool_name == "calendar_schedule_fixture":
        cal = board.setdefault("calendar", {"events": [], "fixtureSchedule": {}})
        cal.setdefault("fixtureSchedule", {})
        date = str(args.get("date") or "").strip()[:10]
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", date):
            return {"error": "Provide a valid YYYY-MM-DD date."}, effects
        fid = args.get("fixtureId")
        q = str(args.get("matchQuery") or "").lower()
        fx = next((f for f in MSL2027_FIXTURES if fid and f["id"] == int(fid)), None)
        if not fx and q:
            for f in MSL2027_FIXTURES:
                a, b = f["t1"].lower(), f["t2"].lower()
                if (a in q or (a == "benzo" and "benzofury" in q)) and (b in q or (b == "benzo" and "benzofury" in q)):
                    fx = f
                    break
        if not fx:
            return {"error": "Could not find matching MSL 2027 fixture."}, effects
        cal["fixtureSchedule"][str(fx["id"])] = {
            "date": date,
            "time": str(args.get("time") or "").strip()[:5],
            "venue": str(args.get("venue") or "").strip()[:80],
        }
        msg = f"Scheduled {fx['t1']} vs {fx['t2']} on {date}"
        save_board_state(conn, board, user, msg)
        effects["actions"].append(msg)
        effects["refreshBoard"] = True
        return {"ok": True, "fixture": fx}, effects

    if tool_name == "calendar_delete":
        cal = board.setdefault("calendar", {"events": [], "fixtureSchedule": {}})
        q = str(args.get("targetTitle") or "").strip().lower()
        ev = next((e for e in (cal.get("events") or []) if q and (q == str(e.get("id", "")).lower() or q in str(e.get("title", "")).lower())), None)
        if ev:
            conf = create_pending_confirmation(
                user["id"], "calendar_delete",
                f"Delete \"{ev.get('title')}\" ({ev.get('date')})",
                "Removes this event from the shared team calendar.",
                {"kind": "custom", "eventId": ev.get("id"), "title": ev.get("title")},
            )
            effects["pendingConfirmation"] = conf
            return {"needsConfirmation": True, "message": conf["label"]}, effects
        for fx in MSL2027_FIXTURES:
            a, b = fx["t1"].lower(), fx["t2"].lower()
            if (a in q or (a == "benzo" and "benzofury" in q)) and (b in q or (b == "benzo" and "benzofury" in q)) and str(fx["id"]) in (cal.get("fixtureSchedule") or {}):
                conf = create_pending_confirmation(
                    user["id"], "calendar_delete",
                    f"Clear date for \"{fx['t1']} vs {fx['t2']}\"",
                    "Clears the scheduled date from the calendar.",
                    {"kind": "fixture", "fixtureId": fx["id"], "title": f"{fx['t1']} vs {fx['t2']}"},
                )
                effects["pendingConfirmation"] = conf
                return {"needsConfirmation": True, "message": conf["label"]}, effects
        return {"error": f"No calendar item matching '{args.get('targetTitle')}' found."}, effects

    if tool_name == "clear_formation_notes":
        form = str(args.get("formation") or board.get("activeFormationId") or "3-2-3-1-1")
        conf = create_pending_confirmation(
            user["id"],
            "clear_formation_notes",
            f"Clear coach notes for {form}",
            "This erases the saved Matchday Notes for this formation.",
            {"formation": form},
        )
        effects["pendingConfirmation"] = conf
        return {"needsConfirmation": True, "message": conf["label"]}, effects

    return {"error": f"Unknown tool: {tool_name}"}, effects


def execute_confirmed_action(conn: sqlite3.Connection, user: dict[str, Any], confirm_id: str, approve: bool) -> dict[str, Any]:
    item = pop_pending_confirmation(confirm_id, user["id"])
    if not item:
        return {"ok": False, "error": "Confirmation expired or not found."}
    if not approve:
        return {"ok": True, "cancelled": True, "reply": f"Cancelled: {item['label']}."}

    tool = item["tool"]
    args = item["args"]
    board, _ = load_board_state(conn)

    if tool == "delete_opponent_team":
        opp = ensure_opponents(board)
        if len(opp["teams"]) <= 1:
            return {"ok": False, "error": "Cannot delete the last opponent team."}
        opp["teams"] = [t for t in opp["teams"] if t.get("id") != args["teamId"]]
        if opp.get("activeTeamId") == args["teamId"]:
            opp["activeTeamId"] = opp["teams"][0]["id"]
        msg = f"Deleted opponent team: {args['teamName']}"
        save_board_state(conn, board, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshBoard": True, "refreshLog": True}

    if tool == "delete_preset":
        presets = [p for p in board.get("presets", []) if isinstance(p, dict)]
        board["presets"] = [p for p in presets if p.get("id") != args.get("presetId") and p.get("name") != args.get("presetName")]
        msg = f"Deleted preset: {args['presetName']}"
        save_board_state(conn, board, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshBoard": True, "refreshLog": True}

    if tool == "clear_opponent_notes":
        team = find_opponent_team(board, args["teamId"])
        if team:
            team["notes"] = ""
        msg = f"Cleared scouting notes ({args['teamName']})"
        save_board_state(conn, board, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshBoard": True, "refreshLog": True}

    if tool == "clear_formation_notes":
        notes_map = board.setdefault("notesByFormation", {})
        notes_map[args["formation"]] = ""
        msg = f"Cleared coach notes ({args['formation']})"
        save_board_state(conn, board, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshBoard": True, "refreshLog": True}

    if tool == "clear_player_notes":
        now_iso = utc_now_iso()
        ai_name = f"{user['display_name']} (via AI)"
        conn.execute(
            "UPDATE players SET notes = '', updated_by = ?, updated_at = ? WHERE id = ?",
            (ai_name, now_iso, args["playerId"]),
        )
        msg = f"Cleared notes for {args['playerName']}"
        log_ai_edit(conn, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshPlayers": True, "refreshLog": True}

    if tool == "calendar_delete":
        cal = board.setdefault("calendar", {"events": [], "fixtureSchedule": {}})
        if args.get("kind") == "custom":
            cal["events"] = [e for e in (cal.get("events") or []) if e.get("id") != args.get("eventId")]
            msg = f"Deleted calendar event: {args.get('title')}"
        else:
            (cal.get("fixtureSchedule") or {}).pop(str(args.get("fixtureId")), None)
            msg = f"Cleared fixture date: {args.get('title')}"
        save_board_state(conn, board, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshBoard": True, "refreshLog": True}

    if tool == "delete_archive_match":
        season = args["season"]
        row = conn.execute("SELECT payload_json FROM season_archive WHERE season = ?", (season,)).fetchone()
        if not row or not row["payload_json"]:
            return {"ok": False, "error": "Archive season not found."}
        payload = json.loads(row["payload_json"])
        payload["matches"] = [m for m in (payload.get("matches") or []) if m.get("id") != args["matchId"]]
        now_iso = utc_now_iso()
        ai_name = f"{user['display_name']} (via AI)"
        conn.execute(
            "UPDATE season_archive SET payload_json = ?, updated_by = ?, updated_at = ? WHERE season = ?",
            (json.dumps(payload, separators=(",", ":")), ai_name, now_iso, season),
        )
        msg = f"Deleted MSL {season} match: BF {args['bfScore']}-{args['oppScore']} {args['opponent']}"
        log_ai_edit(conn, user, msg)
        return {"ok": True, "reply": f"Done — {msg}.", "actions": [msg], "refreshArchive": True, "refreshLog": True}

    return {"ok": False, "error": "Unsupported confirmation action."}


# --------------- Gemini API Function Calling ---------------

GEMINI_TOOL_DECLARATIONS = [
    {
        "name": "analyze_tournament",
        "description": "Calculate live MSL 2027 group standings, qualification scenarios, maximum points, and possible Quarter-Final, Semi-Final, and Final knockout opponents for any team or group.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "team": {"type": "STRING", "description": "Team name (default: Benzo / Benzofury). e.g. Benzo, Monks, Jager, Intercity, Cosmic, Cobra, Zenyx, Mariners, Unemployed, Drakes, Blitz, Timber"},
                "group": {"type": "STRING", "description": "Optional specific group letter: A, B, C, or D"},
            },
        },
    },
    {
        "name": "sync_sheet",
        "description": "Trigger an immediate live sync from the linked Google Sheet to update player contact, Instagram, availability, and positions.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "apply_best_xi",
        "description": "Automatically pick the Best XI (excluding injured players) and place them directly onto the live tactical pitch.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "formation": {"type": "STRING", "description": "e.g. 3-2-3-1-1, 4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2"},
                "opponent": {"type": "STRING", "description": "Optional opponent team name"},
            },
        },
    },
    {
        "name": "generate_match_plan",
        "description": "Generate a tactical match plan against an opponent using live squad ratings and scouting notes, and save it to Matchday Notes.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "opponent": {"type": "STRING"},
                "formation": {"type": "STRING"},
                "saveToNotes": {"type": "BOOLEAN"},
            },
        },
    },
    {
        "name": "update_opponent_board",
        "description": "Change an opponent team's formation (4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 5-3-2, 4-1-4-1, 4-5-1) or swap two players in that opponent's lineup.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "team": {"type": "STRING"},
                "formation": {"type": "STRING"},
                "swapPlayer1": {"type": "STRING"},
                "swapPlayer2": {"type": "STRING"},
            },
            "required": ["team"],
        },
    },
    {
        "name": "add_archive_match",
        "description": "Add a match scoreline to the MSL 2025 or MSL 2026 season archive.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "season": {"type": "STRING", "description": "2025 or 2026"},
                "opponent": {"type": "STRING"},
                "bfScore": {"type": "INTEGER"},
                "oppScore": {"type": "INTEGER"},
                "round": {"type": "STRING"},
                "date": {"type": "STRING"},
                "scorers": {"type": "STRING"},
            },
            "required": ["season", "opponent", "bfScore", "oppScore"],
        },
    },
    {
        "name": "delete_archive_match",
        "description": "Request confirmation to delete a match scoreline from MSL 2025 or MSL 2026 archive.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "season": {"type": "STRING"},
                "opponent": {"type": "STRING"},
            },
            "required": ["season", "opponent"],
        },
    },
    {
        "name": "compare_players",
        "description": "Compare two Benzofury FC players head-to-head using their live OVR, position ratings, availability, and preferred foot.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "player1": {"type": "STRING"},
                "player2": {"type": "STRING"},
            },
            "required": ["player1", "player2"],
        },
    },
    {
        "name": "bulk_update_players",
        "description": "Bulk-update availability across the squad (optionally excluding named players) or adjust a rating by a delta for a position group (GK/DEF/MID/FWD/ALL).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "availability": {"type": "STRING", "description": "FIT, DOUBTFUL, or INJURED"},
                "exceptPlayers": {"type": "ARRAY", "items": {"type": "STRING"}},
                "position": {"type": "STRING", "description": "ALL, GK, DEF, MID, or FWD"},
                "stat": {"type": "STRING", "description": "Rating name to bump/lower"},
                "delta": {"type": "INTEGER", "description": "Change amount between -25 and +25"},
            },
        },
    },
    {
        "name": "query_data",
        "description": "Query live Benzofury squad data, availability, opponents, presets, or edit log.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "topic": {"type": "STRING", "description": "summary | injured | opponents | presets | log"},
            },
        },
    },
    {
        "name": "suggest_lineup",
        "description": "Generate the best starting XI based on live ratings, availability, roles, and optional opponent.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "formation": {"type": "STRING", "description": "e.g. 3-2-3-1-1, 4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2"},
                "opponent": {"type": "STRING", "description": "Optional opponent team name, e.g. Jager or Monks"},
            },
        },
    },
    {
        "name": "suggest_tactics",
        "description": "Analyze unit strengths, weaknesses, injuries, and matchup tips.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "opponent": {"type": "STRING", "description": "Optional opponent team name"},
            },
        },
    },
    {
        "name": "update_player",
        "description": "Store or update player availability, role, jersey number, preferred foot, notes, or position-specific ratings (1-99).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "player": {"type": "STRING", "description": "Player name or ID"},
                "availability": {"type": "STRING", "description": "FIT, DOUBTFUL, or INJURED"},
                "specificRole": {"type": "STRING", "description": "e.g. GK, CB, LB, RB, CDM, CM, CAM, LM, RM, LW, RW, ST"},
                "jerseyNumber": {"type": "INTEGER"},
                "preferredFoot": {"type": "STRING", "description": "Right, Left, or Both"},
                "notes": {"type": "STRING"},
                "notesMode": {"type": "STRING", "description": "append or replace"},
                "stats": {
                    "type": "OBJECT",
                    "description": "Map of stat name (GK: diving/handling/kicking/reflexes/positioning/speed; DEF: pace/tackling/passing/marking/interceptions/physical; MID: pace/vision/passing/dribbling/ball winning/stamina; FWD: pace/finishing/link-up/dribbling/shot power/positioning) to integer 1-99.",
                },
            },
            "required": ["player"],
        },
    },
    {
        "name": "add_opponent_team",
        "description": "Create a new opponent scouting team.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "name": {"type": "STRING"},
                "formation": {"type": "STRING"},
                "notes": {"type": "STRING"},
            },
            "required": ["name"],
        },
    },
    {
        "name": "update_opponent_notes",
        "description": "Append or replace scouting notes for an opponent team (e.g. Jager, Monks).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "team": {"type": "STRING"},
                "note": {"type": "STRING"},
                "mode": {"type": "STRING", "description": "append or replace"},
            },
            "required": ["team", "note"],
        },
    },
    {
        "name": "update_formation_notes",
        "description": "Append or replace coach notes for a formation.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "formation": {"type": "STRING"},
                "note": {"type": "STRING"},
                "mode": {"type": "STRING", "description": "append or replace"},
            },
            "required": ["note"],
        },
    },
    {
        "name": "save_preset",
        "description": "Save the current tactical board state under a named preset.",
        "parameters": {
            "type": "OBJECT",
            "properties": {"name": {"type": "STRING"}},
            "required": ["name"],
        },
    },
    {
        "name": "switch_formation",
        "description": "Switch the live tactical board formation.",
        "parameters": {
            "type": "OBJECT",
            "properties": {"formation": {"type": "STRING"}},
            "required": ["formation"],
        },
    },
    {
        "name": "switch_phase",
        "description": "Switch the 3-phase match switcher to attacking, normal, or defensive.",
        "parameters": {
            "type": "OBJECT",
            "properties": {"phase": {"type": "STRING", "description": "attacking | normal | defensive"}},
            "required": ["phase"],
        },
    },
    {
        "name": "swap_players",
        "description": "Swap two Benzofury players on the pitch/bench.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "player1": {"type": "STRING"},
                "player2": {"type": "STRING"},
            },
            "required": ["player1", "player2"],
        },
    },
    {
        "name": "delete_opponent_team",
        "description": "Request confirmation to delete an opponent team.",
        "parameters": {"type": "OBJECT", "properties": {"team": {"type": "STRING"}}, "required": ["team"]},
    },
    {
        "name": "delete_preset",
        "description": "Request confirmation to delete a saved preset.",
        "parameters": {"type": "OBJECT", "properties": {"name": {"type": "STRING"}}, "required": ["name"]},
    },
    {
        "name": "clear_opponent_notes",
        "description": "Request confirmation to clear scouting notes for an opponent team.",
        "parameters": {"type": "OBJECT", "properties": {"team": {"type": "STRING"}}, "required": ["team"]},
    },
    {
        "name": "clear_formation_notes",
        "description": "Request confirmation to clear coach notes for a formation.",
        "parameters": {"type": "OBJECT", "properties": {"formation": {"type": "STRING"}}},
    },
    {
        "name": "calendar_list",
        "description": "List scheduled calendar events and MSL 2027 fixture dates.",
        "parameters": {"type": "OBJECT", "properties": {"filter": {"type": "STRING"}}},
    },
    {
        "name": "calendar_add",
        "description": "Add a match/friendly, scheduled practice, or team event to the Calendar.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "type": {"type": "STRING", "description": "match, practice, or event"},
                "title": {"type": "STRING"},
                "date": {"type": "STRING", "description": "YYYY-MM-DD"},
                "time": {"type": "STRING", "description": "HH:MM optional"},
                "venue": {"type": "STRING"},
                "notes": {"type": "STRING"},
            },
            "required": ["type", "title", "date"],
        },
    },
    {
        "name": "calendar_update",
        "description": "Edit or move an existing custom calendar event matched by title or id.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "matchTitle": {"type": "STRING"},
                "title": {"type": "STRING"},
                "type": {"type": "STRING"},
                "date": {"type": "STRING"},
                "time": {"type": "STRING"},
                "venue": {"type": "STRING"},
                "notes": {"type": "STRING"},
            },
            "required": ["matchTitle"],
        },
    },
    {
        "name": "calendar_schedule_fixture",
        "description": "Set or update date, time, and venue of an official MSL 2027 group fixture (e.g. Benzo vs Monks).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "fixtureId": {"type": "NUMBER"},
                "matchQuery": {"type": "STRING"},
                "date": {"type": "STRING"},
                "time": {"type": "STRING"},
                "venue": {"type": "STRING"},
            },
            "required": ["date"],
        },
    },
    {
        "name": "calendar_delete",
        "description": "Request confirmation to delete a custom calendar event or clear a scheduled fixture date.",
        "parameters": {
            "type": "OBJECT",
            "properties": {"targetTitle": {"type": "STRING"}, "fixtureId": {"type": "NUMBER"}},
            "required": ["targetTitle"],
        },
    },
    {
        "name": "clear_player_notes",
        "description": "Request confirmation to clear notes for a player.",
        "parameters": {"type": "OBJECT", "properties": {"player": {"type": "STRING"}}, "required": ["player"]},
    },
]


def _build_system_prompt(players: list[dict[str, Any]], board: dict[str, Any]) -> str:
    roster_lines = [
        f"- {p['fullName']} (tag: {p['name']}, {p['pos']}/{p['specificRole']}, OVR {p['ovr']}, {p['availability']}, foot: {p['preferredFoot']}"
        + (f", notes: {p['notes']}" if p["notes"] else "")
        + ")"
        for p in players
    ]
    opp_lines = [
        f"- {t.get('name')} ({t.get('formation', '4-4-2')}, {len(t.get('players', []))} players"
        + (f", notes: {t.get('notes')}" if t.get("notes") else "")
        + ")"
        for t in ensure_opponents(board)["teams"]
    ]
    standings = compute_msl2027_standings(board)
    tourn_lines = [
        f"Group {gk}: " + ", ".join(f"{t['name']} (P{t['p']} GD{t['gd']:+d} {t['pts']}pts)" for t in rows)
        for gk, rows in standings.items()
    ]
    cal = board.get("calendar") or {}
    cal_lines = []
    for ev in (cal.get("events") or []):
        if isinstance(ev, dict) and ev.get("date"):
            cal_lines.append(f"- {ev['date']} {ev.get('time', '')} | {str(ev.get('type', 'event')).upper()} | {ev.get('title', '')}")
    for fx in MSL2027_FIXTURES:
        sch = (cal.get("fixtureSchedule") or {}).get(str(fx["id"]))
        if isinstance(sch, dict) and sch.get("date"):
            cal_lines.append(f"- {sch['date']} {sch.get('time', '')} | FIXTURE | {fx['t1']} vs {fx['t2']} (Group {fx['group']})")
    cal_lines.sort()
    today_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return (
        f"You are Benzofury AI, the concise, practical assistant coach inside Benzofury FC's MSL 2027 Tactical Studio. Today is {today_iso}. "
        "You can read and modify the live club database using your tools (update players/ratings/availability/notes, "
        "manage opponents and scouting notes, switch formations/phases, swap players, save presets, manage the team Calendar via calendar_list/calendar_add/calendar_update/calendar_schedule_fixture/calendar_delete, analyze live MSL 2027 groups/knockout paths/qualification math via analyze_tournament, and give data-driven lineup/tactical advice). "
        "Always use the appropriate delete/clear tool (including calendar_delete) for destructive requests — those automatically prompt the user for confirmation, so tell the user to click Confirm or Cancel. "
        "Keep answers concise, clear, and easy to read (or hear spoken aloud). "
        f"\nActive Formation: {board.get('activeFormationId', '3-2-3-1-1')}"
        f"\nCalendar & Fixtures:\n" + ("\n".join(cal_lines) if cal_lines else "- No scheduled dates yet") +
        f"\nMSL 2027 Live Standings (QF: A1vC2[i], B1vD2[ii], C1vA2[iii], D1vB2[iv] | SF1: i v ii, SF2: iii v iv):\n" + "\n".join(tourn_lines) +
        f"\nSquad ({len(players)}):\n" + "\n".join(roster_lines) +
        f"\nOpponents:\n" + ("\n".join(opp_lines) if opp_lines else "- None")
    )


def _merge_effects(dst: dict[str, Any], src: dict[str, Any]) -> None:
    dst["actions"].extend(src.get("actions") or [])
    dst["refreshPlayers"] = dst["refreshPlayers"] or bool(src.get("refreshPlayers"))
    dst["refreshBoard"] = dst["refreshBoard"] or bool(src.get("refreshBoard"))
    dst["refreshLog"] = dst["refreshLog"] or bool(src.get("refreshLog"))
    dst["refreshArchive"] = dst["refreshArchive"] or bool(src.get("refreshArchive"))
    dst["syncSheet"] = dst["syncSheet"] or bool(src.get("syncSheet"))
    dst["boardCommands"].extend(src.get("boardCommands") or [])
    if src.get("pendingConfirmation"):
        dst["pendingConfirmation"] = src["pendingConfirmation"]


def _call_gemini_http(api_key: str, model: str, payload: dict[str, Any]) -> dict[str, Any]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run_gemini_ai(
    conn: sqlite3.Connection,
    user: dict[str, Any],
    message: str,
    history: list[dict[str, Any]] | None = None,
    audio_b64: str | None = None,
    audio_mime: str | None = None,
) -> dict[str, Any]:
    api_key = get_gemini_key()
    model = get_gemini_model()
    players = load_players(conn)
    board, _ = load_board_state(conn)

    contents: list[dict[str, Any]] = []
    for h in (history or [])[-6:]:
        role = "model" if h.get("role") == "assistant" else "user"
        txt = str(h.get("text") or "").strip()
        if txt:
            contents.append({"role": role, "parts": [{"text": txt}]})

    user_parts: list[dict[str, Any]] = []
    if audio_b64 and audio_mime:
        user_parts.append({"inlineData": {"mimeType": audio_mime, "data": audio_b64}})
    if message:
        user_parts.append({"text": message})
    elif audio_b64:
        user_parts.append({"text": "Listen to this voice command from the coach and carry it out."})
    contents.append({"role": "user", "parts": user_parts})

    combined_effects: dict[str, Any] = {
        "actions": [],
        "refreshPlayers": False,
        "refreshBoard": False,
        "refreshLog": False,
        "refreshArchive": False,
        "syncSheet": False,
        "boardCommands": [],
        "pendingConfirmation": None,
    }

    system_text = _build_system_prompt(players, board)
    reply_text = ""

    for _round in range(4):
        req_body = {
            "systemInstruction": {"parts": [{"text": system_text}]},
            "contents": contents,
            "tools": [{"functionDeclarations": GEMINI_TOOL_DECLARATIONS}],
            "generationConfig": {"temperature": 0.4, "maxOutputTokens": 700},
        }
        data = _call_gemini_http(api_key, model, req_body)
        candidates = data.get("candidates") or []
        if not candidates:
            break
        content = candidates[0].get("content") or {}
        parts = content.get("parts") or []
        contents.append({"role": "model", "parts": parts})

        fn_calls = [p["functionCall"] for p in parts if "functionCall" in p]
        text_parts = [p["text"] for p in parts if "text" in p]
        if text_parts:
            reply_text = "\n".join(text_parts).strip()

        if not fn_calls:
            break

        fn_response_parts = []
        for fc in fn_calls:
            t_name = fc.get("name", "")
            t_args = fc.get("args") or {}
            res, eff = execute_tool(t_name, t_args, conn, user)
            _merge_effects(combined_effects, eff)
            fn_response_parts.append({
                "functionResponse": {"name": t_name, "response": {"result": res}}
            })
        contents.append({"role": "user", "parts": fn_response_parts})

    if not reply_text:
        if combined_effects["pendingConfirmation"]:
            reply_text = f"Please confirm: {combined_effects['pendingConfirmation']['label']}?"
        elif combined_effects["actions"]:
            reply_text = "Done! " + "; ".join(combined_effects["actions"])
        else:
            reply_text = "I processed that request."

    return {
        "ok": True,
        "mode": "gemini",
        "reply": reply_text,
        **combined_effects,
    }


# --------------- Free Built-in Offline Assistant ---------------

def _extract_opponent_from_text(text_low: str, board: dict[str, Any]) -> str:
    for t in ensure_opponents(board)["teams"]:
        nm = str(t.get("name") or "").strip()
        if nm and re.search(rf"\b{re.escape(nm.lower())}\b", text_low):
            return nm
    return ""


def _extract_formation_from_text(text_low: str) -> str:
    m = re.search(r"\b(\d-\d-\d-\d(?:-\d)?|\d-\d-\d)\b", text_low)
    if m:
        candidate = m.group(1)
        if candidate in VALID_FORMATIONS:
            return candidate
        for f in VALID_FORMATIONS:
            if f.startswith(candidate):
                return f
    return ""


def run_builtin_ai(conn: sqlite3.Connection, user: dict[str, Any], message: str) -> dict[str, Any]:
    raw = str(message or "").strip()
    low = raw.lower()
    players = load_players(conn)
    board, _ = load_board_state(conn)
    form_match = _extract_formation_from_text(low)

    def reply_with_tool(tool: str, args: dict[str, Any], custom_reply: str | None = None) -> dict[str, Any]:
        res, eff = execute_tool(tool, args, conn, user)
        if res.get("error"):
            return {"ok": True, "mode": "builtin", "reply": res["error"], **eff}
        text = custom_reply or res.get("text") or res.get("summary") or res.get("message") or "Done!"
        if eff.get("pendingConfirmation"):
            text = f"Please confirm before I delete this:\n{eff['pendingConfirmation']['label']}"
        return {"ok": True, "mode": "builtin", "reply": text, **eff}

    if not raw:
        return {"ok": True, "mode": "builtin", "reply": "Ask me to update a player, save/delete notes or opponents, switch formations, or suggest your best XI!"}

    # Help
    if re.search(r"\b(help|what can you do|commands)\b", low):
        return {
            "ok": True,
            "mode": "builtin",
            "reply": (
                "Here's what I can do right now (free built-in mode):\n"
                "• Sync Google Sheet: \"Sync sheet\" / \"Refresh data from Google Sheet\"\n"
                "• Update player status: \"Mark Tomojit doubtful\" / \"Kundan is injured\" / \"Mark Jishnu fit\"\n"
                "• Update ratings: \"Set Gurpreet reflexes to 88\" / \"Change Kundan finishing 86\"\n"
                "• Save notes: \"Note for Jager: weak on left wing\" / \"Note for Kundan: press high\"\n"
                "• Manage teams: \"Add opponent team Tigers\" / \"Delete opponent Tigers\"\n"
                "• Board control: \"Switch to 4-3-3\" / \"Attacking mode\" / \"Swap Kundan and Rittik\"\n"
                "• Suggestions: \"Best XI\", \"Best lineup vs Jager\", \"Spot weaknesses\", \"Who is injured?\"\n"
                "• Delete safely: Any delete/clear asks you to Confirm or Cancel first."
            ),
        }

    # 0. Google Sheet instant sync
    if re.search(r"\b(sync|refresh|pull|fetch)\b.*\b(sheet|google\s*sheet|spreadsheet|doc|roster)\b|\bsync\s+now\b", low):
        return reply_with_tool("sync_sheet", {}, "Syncing the latest player data from Google Sheet...")

    # 0a. MSL 2027 Tournament / Knockout / Qualification / Points Table calculations
    if re.search(r"\b(knockout|knockouts|quarter|semi|semifinal|final|qualif|standings|points\s*table|group\s+[abcd]|who\s+can\s+.*face|who\s+will\s+.*play|max\s+points|bracket|fixtures?)\b", low):
        mg = re.search(r"\bgroup\s+([abcd])\b", low)
        grp_filter = mg.group(1).upper() if mg else ""
        team_found = "Benzo"
        for gk_t, teams_t in MSL2027_GROUPS.items():
            for tt in teams_t:
                if re.search(rf"\b{re.escape(tt['name'].lower())}\b", low):
                    team_found = tt["name"]
                    break
        if grp_filter and re.search(r"\b(table|standings)\b", low) and "face" not in low and "knockout" not in low:
            return reply_with_tool("analyze_tournament", {"team": team_found, "group": grp_filter})
        return reply_with_tool("analyze_tournament", {"team": team_found})

    # 0b. Apply Best XI directly onto pitch
    if re.search(r"\b(put|apply|set|place|load|fill)\b.*\b(best\s*(?:xi|11)|starting\s*(?:xi|11)|lineup)\b", low):
        opp_name = _extract_opponent_from_text(low, board)
        form = form_match or board.get("activeFormationId", "3-2-3-1-1")
        return reply_with_tool("apply_best_xi", {"formation": form, "opponent": opp_name})

    # 0c. Generate match plan
    if re.search(r"\b(game\s*plan|match\s*plan|plan\s+(?:for|against|vs))\b", low):
        opp_name = _extract_opponent_from_text(low, board)
        form = form_match or board.get("activeFormationId", "3-2-3-1-1")
        return reply_with_tool("generate_match_plan", {"opponent": opp_name, "formation": form, "saveToNotes": True})

    # 0d. Compare two players
    m_cmp = re.search(r"\bcompare\s+([A-Za-z]+)\s+(?:vs|and|with|to)\s+([A-Za-z]+)\b", raw, re.I)
    if m_cmp:
        return reply_with_tool("compare_players", {"player1": m_cmp.group(1), "player2": m_cmp.group(2)})

    # 0e. Add / delete archive match scoreline
    m_arch_add = re.search(r"\badd\s+(2025|2026)\s+(?:result|match|score(?:line)?)\s*:?\s*(?:benzofury|bf)?\s*(\d{1,2})\s*[-:]\s*(\d{1,2})\s+(.+)$", raw, re.I)
    if m_arch_add:
        return reply_with_tool("add_archive_match", {
            "season": m_arch_add.group(1),
            "bfScore": int(m_arch_add.group(2)),
            "oppScore": int(m_arch_add.group(3)),
            "opponent": m_arch_add.group(4).strip(" .!?"),
        })
    m_arch_del = re.search(r"\b(?:delete|remove)\s+(2025|2026)\s+(?:result|match)\s+(?:vs\s+|against\s+)?(.+)$", raw, re.I)
    if m_arch_del:
        return reply_with_tool("delete_archive_match", {"season": m_arch_del.group(1), "opponent": m_arch_del.group(2).strip(" .!?")})

    # 0f. Opponent board control ("set Jager formation to 4-3-3" / "swap A and B in Jager")
    m_opp_form = re.search(r"\b(?:set|change|switch)\s+([A-Za-z0-9 ]+?)(?:'s)?\s+(?:formation|shape)\s+(?:to\s+)?(\d-\d-\d(?:-\d)?)\b", raw, re.I)
    if m_opp_form and find_opponent_team(board, m_opp_form.group(1).strip()):
        return reply_with_tool("update_opponent_board", {"team": m_opp_form.group(1).strip(), "formation": m_opp_form.group(2)})
    m_opp_swap = re.search(r"\bswap\s+([A-Za-z]+)\s+(?:and|with)\s+([A-Za-z]+)\s+in\s+([A-Za-z0-9 ]+)$", raw, re.I)
    if m_opp_swap and find_opponent_team(board, m_opp_swap.group(3).strip()):
        return reply_with_tool("update_opponent_board", {"team": m_opp_swap.group(3).strip(), "swapPlayer1": m_opp_swap.group(1), "swapPlayer2": m_opp_swap.group(2)})

    # 0g. Bulk update ("mark everyone fit except Kundan" / "bump all defenders stamina by 2")
    m_bulk_av = re.search(r"\bmark\s+(?:everyone|all(?:\s+players)?)\s+(fit|injured|doubtful)(?:\s+except\s+(.+))?$", raw, re.I)
    if m_bulk_av:
        return reply_with_tool("bulk_update_players", {"availability": m_bulk_av.group(1).upper(), "exceptPlayers": m_bulk_av.group(2) or ""})
    stat_names_pat_bulk = "|".join(sorted(STAT_ALIAS_MAP.keys(), key=len, reverse=True))
    m_bulk_stat = re.search(rf"\b(bump|boost|increase|raise|lower|reduce|drop)\s+all\s+(gk|goalkeeper|def|defender|mid|midfielder|fwd|attacker|atk|player)s?(?:'s|s')?\s+({stat_names_pat_bulk})\s+(?:by\s+)?(\d{{1,2}})\b", raw, re.I)
    if m_bulk_stat:
        verb = m_bulk_stat.group(1).lower()
        grp_raw = m_bulk_stat.group(2).lower()
        pos_map = {"gk": "GK", "goalkeeper": "GK", "def": "DEF", "defender": "DEF", "mid": "MID", "midfielder": "MID", "fwd": "FWD", "attacker": "FWD", "atk": "FWD", "player": "ALL"}
        delta = int(m_bulk_stat.group(4))
        if verb in ("lower", "reduce", "drop"):
            delta = -delta
        return reply_with_tool("bulk_update_players", {"position": pos_map.get(grp_raw, "ALL"), "stat": m_bulk_stat.group(3), "delta": delta})

    # 1. Destructive / Delete / Clear commands (always ask confirmation!)
    m_del_opp = re.search(r"\b(?:delete|remove)\s+(?:opponent(?:\s+team)?|team)\s+(.+)$", raw, re.I)
    if m_del_opp:
        return reply_with_tool("delete_opponent_team", {"team": m_del_opp.group(1).strip(" .!?")})

    m_del_preset = re.search(r"\b(?:delete|remove)\s+preset\s+(.+)$", raw, re.I)
    if m_del_preset:
        return reply_with_tool("delete_preset", {"name": m_del_preset.group(1).strip(" .!?")})

    m_clr_notes = re.search(r"\b(?:clear|delete|remove|erase)\s+(?:scouting\s+)?notes?\s+(?:for|of|on)\s+(.+)$", raw, re.I)
    if m_clr_notes:
        target = m_clr_notes.group(1).strip(" .!?")
        if find_opponent_team(board, target):
            return reply_with_tool("clear_opponent_notes", {"team": target})
        if find_player_by_query(players, target):
            return reply_with_tool("clear_player_notes", {"player": target})
        return reply_with_tool("clear_formation_notes", {"formation": target})

    if re.search(r"\b(?:clear|delete|remove)\s+(?:formation|matchday|coach)\s+notes?\b", low):
        return reply_with_tool("clear_formation_notes", {})

    # 2. Add opponent team
    m_add_opp = re.search(r"\b(?:add|create|new)\s+(?:opponent(?:\s+team)?|team)\s+([A-Za-z0-9 &._-]+)", raw, re.I)
    if m_add_opp:
        name = m_add_opp.group(1).strip(" .!?")
        return reply_with_tool("add_opponent_team", {"name": name}, f"Added opponent team \"{name}\" to your scouting board.")

    # 3. Save preset
    m_preset = re.search(r"\bsave\s+(?:this\s+)?preset(?:\s+(?:as|called|named))?\s+(.+)$", raw, re.I)
    if m_preset:
        pname = m_preset.group(1).strip(" .!?")
        return reply_with_tool("save_preset", {"name": pname}, f"Saved current lineup as preset \"{pname}\".")

    # 4. Notes for opponent or player
    m_note = re.search(r"\b(?:add\s+)?(?:scouting\s+)?notes?\s+(?:for|on|to)\s+([^:]+?)\s*[:\-]\s*(.+)$", raw, re.I)
    if m_note:
        target = m_note.group(1).strip()
        note_text = m_note.group(2).strip()
        if find_opponent_team(board, target):
            return reply_with_tool("update_opponent_notes", {"team": target, "note": note_text}, f"Saved scouting note for {target}: \"{note_text}\"")
        if find_player_by_query(players, target):
            return reply_with_tool("update_player", {"player": target, "notes": note_text}, f"Saved note for {target}: \"{note_text}\"")
        return reply_with_tool("update_formation_notes", {"formation": target, "note": note_text}, f"Saved formation note for {target}.")

    # 5. Player availability update ("make X to doubtful from injured", "change X from injured to doubtful", "mark X doubtful", "X is injured")
    m_av = re.search(r"\b(?:make|change|move|update|set|mark)\s+(.+?)\s+(?:status\s+)?(?:to|as)\s+(fit|injured|doubtful)\s+from\s+(?:fit|injured|doubtful)\b", raw, re.I)
    if m_av:
        p_query, status = m_av.group(1).strip(), m_av.group(2).upper()
    else:
        m_av = re.search(r"\b(?:make|change|move|update|set|mark)\s+(.+?)\s+from\s+(?:fit|injured|doubtful)\s+(?:to|into|as)\s+(fit|injured|doubtful)\b", raw, re.I)
        if m_av:
            p_query, status = m_av.group(1).strip(), m_av.group(2).upper()
        else:
            m_av = re.search(r"\b(?:make|mark|set|change|update)\s+([A-Za-z ]+?)\s+(?:(?:as|to)\s+)?(fit|injured|doubtful)\b", raw, re.I)
            if not m_av:
                m_av = re.search(r"\b([A-Za-z][A-Za-z ]{1,28}?)\s+(?:is|looks|now)\s+(fit|injured|doubtful)\b", raw, re.I)
            p_query, status = (m_av.group(1).strip(), m_av.group(2).upper()) if m_av else ("", "")
    if p_query and status:
        p = find_player_by_query(players, p_query)
        if p:
            return reply_with_tool("update_player", {"player": p["id"], "availability": status}, f"Updated {p['fullName']} to {status}.")

    # 6. Player rating update ("set Gurpreet reflexes to 88")
    stat_names_pat = "|".join(sorted(STAT_ALIAS_MAP.keys(), key=len, reverse=True))
    m_stat = re.search(rf"\b(?:set|change|update|make)\s+([A-Za-z]+)\s+({stat_names_pat})\s+(?:to\s+)?(\d{{1,2}})\b", raw, re.I)
    if m_stat:
        p_query, s_name, s_val = m_stat.group(1), m_stat.group(2), int(m_stat.group(3))
        p = find_player_by_query(players, p_query)
        if p:
            return reply_with_tool(
                "update_player",
                {"player": p["id"], "stats": {s_name: s_val}},
                f"Updated {p['name']}'s {s_name.title()} rating to {s_val}!",
            )

    # 7. Swap two players
    m_swap = re.search(r"\bswap\s+([A-Za-z]+)\s+(?:and|with|for)\s+([A-Za-z]+)\b", raw, re.I)
    if m_swap:
        return reply_with_tool("swap_players", {"player1": m_swap.group(1), "player2": m_swap.group(2)})

    # 8. Switch formation or phase
    if re.search(r"\b(attacking|ball on us)\s*(?:mode|phase|shape)?\b", low):
        return reply_with_tool("switch_phase", {"phase": "attacking"}, "Switched the board to Attacking phase!")
    if re.search(r"\b(defensive|opp ball|opponent ball)\s*(?:mode|phase|shape)?\b", low):
        return reply_with_tool("switch_phase", {"phase": "defensive"}, "Switched the board to Defensive phase!")
    if re.search(r"\b(normal|kickoff)\s*(?:mode|phase|shape)?\b", low):
        return reply_with_tool("switch_phase", {"phase": "normal"}, "Switched the board to Normal Kickoff phase!")
    if form_match and re.search(r"\b(switch|use|set|change|play|formation|shape)\b", low):
        return reply_with_tool("switch_formation", {"formation": form_match}, f"Switched tactical board to {form_match}!")

    # 9. Best XI / Lineup suggestion
    if re.search(r"\b(best\s*(?:xi|11|lineup|team)|suggest\s*(?:a\s*)?(?:xi|11|lineup|team)|starting\s*(?:xi|11)|who should start)\b", low):
        opp_name = _extract_opponent_from_text(low, board)
        form = form_match or board.get("activeFormationId", "3-2-3-1-1")
        return reply_with_tool("suggest_lineup", {"formation": form, "opponent": opp_name})

    # 10. Tactics / Weaknesses / Matchup suggestions
    if re.search(r"\b(suggest|advice|weakness|weak|strength|strong|strategy|tactic|scout|how should we play|against|vs)\b", low):
        opp_name = _extract_opponent_from_text(low, board)
        return reply_with_tool("suggest_tactics", {"opponent": opp_name})

    # 11. Queries
    if re.search(r"\b(injur|doubtful|available|fitness|who is out)\b", low):
        res, _ = execute_tool("query_data", {"topic": "injured"}, conn, user)
        inj = res.get("injured") or []
        dbt = res.get("doubtful") or []
        return {
            "ok": True,
            "mode": "builtin",
            "reply": (
                f"Squad Availability: {res.get('fitCount', 0)} FIT.\n"
                f"• Injured ({len(inj)}): {', '.join(inj) if inj else 'None'}\n"
                f"• Doubtful ({len(dbt)}): {', '.join(dbt) if dbt else 'None'}"
            ),
        }

    if re.search(r"\b(opponent|opponents|teams)\b", low):
        res, _ = execute_tool("query_data", {"topic": "opponents"}, conn, user)
        opps = res.get("opponents") or []
        lines = [f"• {o['name']} ({o['formation']}, {o['players']} players)" + (f" — {o['notes']}" if o["notes"] else "") for o in opps]
        return {"ok": True, "mode": "builtin", "reply": "Opponent Teams:\n" + ("\n".join(lines) if lines else "None added yet.")}

    if re.search(r"\b(log|history|last edit|who edited)\b", low):
        res, _ = execute_tool("query_data", {"topic": "log"}, conn, user)
        edits = res.get("recentEdits") or []
        lines = [f"• {e['user']}: {e['action']}" for e in edits[:6]]
        return {"ok": True, "mode": "builtin", "reply": "Recent Edits:\n" + ("\n".join(lines) if lines else "No edits yet.")}

    # Default smart summary + tip
    res, _ = execute_tool("query_data", {"topic": "summary"}, conn, user)
    top_str = ", ".join(f"{p['name']} ({p['ovr']})" for p in res.get("topRated", [])[:4])
    return {
        "ok": True,
        "mode": "builtin",
        "reply": (
            f"I'm running in free built-in mode (add a free GEMINI_API_KEY to .env for full conversational AI).\n"
            f"Quick snapshot: {res.get('activeFormation')} • {res.get('fit')}/{res.get('totalPlayers')} FIT • Top OVR: {top_str}.\n"
            "Try: \"Best XI\", \"Mark Tomojit doubtful\", \"Note for Jager: press high\", \"Switch to 4-3-3\", or type \"help\"."
        ),
    }


# --------------- Unified entry point ---------------

def handle_ai_message(
    conn: sqlite3.Connection,
    user: dict[str, Any],
    message: str,
    history: list[dict[str, Any]] | None = None,
    audio_b64: str | None = None,
    audio_mime: str | None = None,
) -> dict[str, Any]:
    if get_gemini_key():
        try:
            return run_gemini_ai(conn, user, message, history, audio_b64, audio_mime)
        except Exception as exc:
            # Graceful fallback to free built-in assistant
            fb = run_builtin_ai(conn, user, message)
            reason = "rate limit" if "429" in str(exc) else "connection issue"
            fb["reply"] = f"(Gemini unavailable — {reason}; using free built-in mode)\n\n{fb['reply']}"
            fb["mode"] = "builtin-fallback"
            return fb
    return run_builtin_ai(conn, user, message)


def _clamp_pt(pt: Any, default_x: float = 50.0, default_y: float = 50.0) -> dict[str, float]:
    try:
        x = max(5.0, min(95.0, float(pt.get("x", default_x))))
        y = max(6.0, min(93.0, float(pt.get("y", default_y))))
        return {"x": round(x, 1), "y": round(y, 1)}
    except Exception:
        return {"x": default_x, "y": default_y}


def _fallback_custom_play(prompt: str) -> dict[str, Any]:
    low = prompt.lower()
    if "corner" in low or "set" in low or "free kick" in low:
        return {
            "name": f"Custom Set-Piece: {prompt[:30]}",
            "category": "Set-Piece",
            "summary": "Coordinated decoy run followed by a sharp delivery into the danger zone.",
            "steps": [
                "Hold back-post runners outside the 6-yard line to create central space.",
                "Trigger a near-post dart to pull defenders forward.",
                "Deliver into the vacated channel for the attacking finish.",
            ],
            "frames": [
                {"ball": {"x": 92, "y": 6}, "spots": [{"x": 50, "y": 86}, {"x": 34, "y": 58}, {"x": 66, "y": 58}, {"x": 50, "y": 42}, {"x": 90, "y": 8}, {"x": 40, "y": 24}, {"x": 60, "y": 24}, {"x": 48, "y": 28}, {"x": 56, "y": 18}, {"x": 42, "y": 16}, {"x": 50, "y": 14}]},
                {"ball": {"x": 54, "y": 16}, "spots": [{"x": 50, "y": 86}, {"x": 34, "y": 56}, {"x": 66, "y": 56}, {"x": 50, "y": 40}, {"x": 80, "y": 18}, {"x": 46, "y": 14}, {"x": 58, "y": 14}, {"x": 50, "y": 20}, {"x": 64, "y": 10}, {"x": 38, "y": 12}, {"x": 52, "y": 10}]},
                {"ball": {"x": 48, "y": 8}, "spots": [{"x": 50, "y": 86}, {"x": 34, "y": 56}, {"x": 66, "y": 56}, {"x": 50, "y": 38}, {"x": 74, "y": 22}, {"x": 44, "y": 12}, {"x": 56, "y": 12}, {"x": 50, "y": 18}, {"x": 60, "y": 9}, {"x": 42, "y": 9}, {"x": 49, "y": 8}]},
            ],
        }
    if "press" in low or "defen" in low:
        return {
            "name": f"Custom Press: {prompt[:30]}",
            "category": "Pressing",
            "summary": "Compact trap forcing the ball wide before jumping on the backwards trigger pass.",
            "steps": [
                "Stay narrow in a compact mid-block covering the central passing lane.",
                "Angle the striker's curve run to force the opponent towards the touchline.",
                "Fullback and nearest CM swarm simultaneously to win possession and break fast.",
            ],
            "frames": [
                {"ball": {"x": 50, "y": 32}, "spots": [{"x": 50, "y": 90}, {"x": 28, "y": 72}, {"x": 50, "y": 74}, {"x": 72, "y": 72}, {"x": 38, "y": 58}, {"x": 62, "y": 58}, {"x": 24, "y": 48}, {"x": 50, "y": 50}, {"x": 76, "y": 48}, {"x": 50, "y": 38}, {"x": 50, "y": 26}]},
                {"ball": {"x": 78, "y": 36}, "spots": [{"x": 50, "y": 88}, {"x": 36, "y": 66}, {"x": 56, "y": 68}, {"x": 76, "y": 64}, {"x": 48, "y": 52}, {"x": 68, "y": 48}, {"x": 38, "y": 44}, {"x": 60, "y": 40}, {"x": 82, "y": 38}, {"x": 64, "y": 30}, {"x": 70, "y": 22}]},
                {"ball": {"x": 68, "y": 28}, "spots": [{"x": 50, "y": 86}, {"x": 34, "y": 60}, {"x": 54, "y": 60}, {"x": 74, "y": 56}, {"x": 48, "y": 46}, {"x": 66, "y": 38}, {"x": 32, "y": 32}, {"x": 56, "y": 30}, {"x": 80, "y": 26}, {"x": 62, "y": 20}, {"x": 54, "y": 14}]},
            ],
        }
    return {
        "name": f"AI Play: {prompt[:32]}",
        "category": "Attacking",
        "summary": "Fast vertical progression through the half-space into a cutback finish.",
        "steps": [
            "Play into the central pivot to draw the opposition midfield up.",
            "Slip a forward pass into the wide channel runner on the overlap.",
            "Pull back sharply to the penalty spot for the arriving attacking midfielder.",
        ],
        "frames": [
            {"ball": {"x": 48, "y": 62}, "spots": [{"x": 50, "y": 90}, {"x": 24, "y": 76}, {"x": 50, "y": 78}, {"x": 76, "y": 76}, {"x": 38, "y": 62}, {"x": 62, "y": 62}, {"x": 16, "y": 48}, {"x": 50, "y": 50}, {"x": 84, "y": 48}, {"x": 50, "y": 38}, {"x": 50, "y": 22}]},
            {"ball": {"x": 82, "y": 28}, "spots": [{"x": 50, "y": 88}, {"x": 28, "y": 68}, {"x": 52, "y": 68}, {"x": 74, "y": 62}, {"x": 42, "y": 50}, {"x": 64, "y": 46}, {"x": 24, "y": 30}, {"x": 52, "y": 36}, {"x": 86, "y": 24}, {"x": 58, "y": 22}, {"x": 44, "y": 16}]},
            {"ball": {"x": 52, "y": 18}, "spots": [{"x": 50, "y": 86}, {"x": 28, "y": 64}, {"x": 52, "y": 64}, {"x": 72, "y": 58}, {"x": 44, "y": 46}, {"x": 64, "y": 42}, {"x": 32, "y": 18}, {"x": 52, "y": 20}, {"x": 84, "y": 14}, {"x": 56, "y": 14}, {"x": 42, "y": 11}]},
        ],
    }


def generate_custom_play(conn: sqlite3.Connection, prompt: str) -> dict[str, Any]:
    clean_prompt = str(prompt or "").strip()[:240]
    if not clean_prompt:
        return {"ok": False, "error": "Please describe the play you want AI to create."}

    key = get_gemini_key()
    if not key:
        play = _fallback_custom_play(clean_prompt)
        play["id"] = f"play-{int(time.time() * 1000)}"
        return {"ok": True, "mode": "builtin", "play": play}

    players = load_players(conn)
    board, _ = load_board_state(conn)
    active_form = board.get("activeFormationId", "3-2-3-1-1")
    top_names = ", ".join(p["name"] for p in sorted(players, key=lambda x: x["ovr"], reverse=True)[:8])
    instruction = (
        "Design a realistic 11-a-side football play on a vertical pitch where x is 0..100 (left to right) "
        "and y is 0..100 (0 = attacking goal at top, 100 = own goal at bottom, slot 0 is GK around y=88). "
        "Return ONLY valid JSON (no markdown fences) with this exact schema:\n"
        '{"name":"short title","category":"Build-Up|Attacking|Pressing|Set-Piece","summary":"1 sentence",'
        '"steps":["step 1","step 2","step 3"],'
        '"frames":[{"ball":{"x":50,"y":60},"spots":[{"x":50,"y":90}, ... 11 total]}, ... 3 frames total]}\n'
        f"Team: Benzofury FC ({active_form}). Key players: {top_names}.\n"
        f"Coach request: {clean_prompt}"
    )
    try:
        res = _call_gemini_http(key, get_gemini_model(), {
            "contents": [{"parts": [{"text": instruction}]}],
            "generationConfig": {"temperature": 0.55, "maxOutputTokens": 1200, "responseMimeType": "application/json"},
        })
        raw_txt = res["candidates"][0]["content"]["parts"][0]["text"].strip()
        raw_txt = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_txt).strip()
        data = json.loads(raw_txt)
        frames_out = []
        for fr in (data.get("frames") or [])[:4]:
            spots_in = fr.get("spots") or []
            if len(spots_in) < 11:
                continue
            frames_out.append({
                "ball": _clamp_pt(fr.get("ball") or {"x": 50, "y": 50}),
                "spots": [_clamp_pt(pt) for pt in spots_in[:11]],
            })
        if len(frames_out) < 2:
            raise ValueError("Not enough frames")
        cat = str(data.get("category") or "Attacking")
        if cat not in ("Build-Up", "Attacking", "Pressing", "Set-Piece"):
            cat = "Attacking"
        play = {
            "id": f"play-{int(time.time() * 1000)}",
            "name": str(data.get("name") or clean_prompt)[:52],
            "category": cat,
            "summary": str(data.get("summary") or "Custom AI tactical play.")[:220],
            "steps": [str(s)[:160] for s in (data.get("steps") or [])[:4]],
            "frames": frames_out,
        }
        return {"ok": True, "mode": "gemini", "play": play}
    except Exception:
        play = _fallback_custom_play(clean_prompt)
        play["id"] = f"play-{int(time.time() * 1000)}"
        return {"ok": True, "mode": "builtin-fallback", "play": play}
