#!/usr/bin/env python3
"""howmuchwaterdidaiused - webhook for macOS and Linux (Python 3.8+, standard library only).

Counts the stats of your work with AI assistants on this computer (Claude Code, OpenAI Codex CLI,
Antigravity, Cursor: the sources you switch on) and sends them to your account. It shows nothing and
saves no reports; you see the report on the site.

    python3 howmuchwaterdidaiused.py --install     questions + sending in the background (launchd / systemd / cron)
    python3 howmuchwaterdidaiused.py               send new data now
    python3 howmuchwaterdidaiused.py --all         send the whole history again
    python3 howmuchwaterdidaiused.py --status      what is set up, last log lines
    python3 howmuchwaterdidaiused.py --uninstall   stop sending in the background and remove the webhook

It computes exactly what the Windows webhook (build-report.ps1 + sync.ps1 + sources/source-*.ps1)
computes, so reports from different computers line up. The source adapters live in this one file (no
downloads): each reads its tool's local logs into the same events, and the shared core turns them into
prompts, prices them and sends them in one request, every prompt tagged with its source (src). Working folder: ~/Library/Application Support/howmuchwaterdidaiused (macOS),
${XDG_DATA_HOME:-~/.local/share}/howmuchwaterdidaiused (Linux).
"""
import argparse
import datetime as _dt
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

AGENT_VERSION = "1.1.1"
APP = "howmuchwaterdidaiused"

# ===== filled in by the site when you download the agent (your account key and the counting rules) =====
AGENT_CONFIG = None   # {"server": ..., "apiKey": ..., "lang": "pl"|"en", "sources": [...], "shareText": bool, "shareProjects": bool}
AGENT_FILES = None    # {"reguly.json": "...", "woda.json": "...", "ceny.json": "..."}
# ===== end of the part filled in by the site =====

EXCERPT_LENGTH = 200
IDLE_GAP_MINUTES = 15
CACHE_VERSION = 3
PRICE_URL = "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json"
TICKS_EPOCH = 621355968000000000      # .NET ticks (100 ns since 0001-01-01) at 1970-01-01
TICKS_DAY = 864000000000
TICKS_SEC = 10000000
IS_MAC = sys.platform == "darwin"


# ----------------------------------------------------------------------------------------------
# Small helpers
# ----------------------------------------------------------------------------------------------
def data_dir():
    if IS_MAC:
        return os.path.expanduser("~/Library/Application Support/" + APP)
    base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return os.path.join(base, APP)


def projects_dir():
    base = os.environ.get("CLAUDE_CONFIG_DIR") or os.path.expanduser("~/.claude")
    return os.path.join(base, "projects")


def codex_dir():
    base = os.environ.get("CODEX_HOME") or os.path.expanduser("~/.codex")
    return os.path.join(base, "sessions")


def antigravity_dir():
    return os.path.expanduser("~/.gemini/antigravity")


def cursor_db():
    if IS_MAC:
        base = os.path.expanduser("~/Library/Application Support/Cursor")
    else:
        base = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "Cursor")
    return os.path.join(base, "User", "globalStorage", "state.vscdb")


# Data sources, in the order shown to the user. The ids are the same as on Windows and in the database.
SOURCES = ("claude-code", "codex", "antigravity", "cursor")
SOURCE_NAMES = {"claude-code": "Claude Code", "codex": "OpenAI Codex CLI", "antigravity": "Antigravity", "cursor": "Cursor"}


def source_path(src):
    """Where a source keeps its local logs (shown to the user, used to detect the tool)."""
    return {"claude-code": projects_dir, "codex": codex_dir,
            "antigravity": lambda: os.path.join(antigravity_dir(), "brain"), "cursor": cursor_db}[src]()


def detect_sources():
    """{source id: True when its logs are on this computer}."""
    return {s: (os.path.isfile if s == "cursor" else os.path.isdir)(source_path(s)) for s in SOURCES}


def active_sources(cfg):
    """Switched-on sources from the settings: known ids only, each once, in the order given."""
    out = []
    for s in cfg.get("sources") or []:
        s = str(s)
        if s in SOURCES and s not in out:
            out.append(s)
    return out


_RX_SID = re.compile(r"[^A-Za-z0-9_-]")


def norm_sid(sid):
    """Session id as the site takes it (^[\\w-]{1,64}$, ASCII): other characters become _."""
    return _RX_SID.sub("_", str(sid))[:64] or "session"


def read_json(path, default=None):
    try:
        with open(path, "r", encoding="utf-8-sig") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def write_json(path, obj, text=None):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text if text is not None else json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    os.replace(tmp, path)


_TS = re.compile(r"^\s*(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(?:[.,](\d+))?\s*(Z|[+-]\d\d(?::?\d\d)?)?\s*$", re.I)


def parse_ticks(s):
    """ISO 8601 timestamp -> UTC .NET ticks (like [DateTimeOffset]::Parse(...).UtcTicks)."""
    m = _TS.match(s or "")
    if not m:
        raise ValueError("bad timestamp: %r" % s)
    y, mo, d, h, mi, se, frac, tz = m.groups()
    base = _dt.datetime(int(y), int(mo), int(d), int(h), int(mi), int(se))
    frac_ticks = int((frac or "0")[:7].ljust(7, "0"))
    if tz is None:   # no zone: local time, like .NET
        return TICKS_EPOCH + int(time.mktime(base.timetuple())) * TICKS_SEC + frac_ticks
    if tz.upper() == "Z":
        offset_sec = 0
    else:
        sign = -1 if tz[0] == "-" else 1
        digits = tz[1:].replace(":", "")
        offset_sec = sign * (int(digits[:2]) * 3600 + (int(digits[2:4]) * 60 if len(digits) > 2 else 0))
    secs = (base - _dt.datetime(1970, 1, 1)).days * 86400 + (base - _dt.datetime(1970, 1, 1)).seconds - offset_sec
    return TICKS_EPOCH + secs * TICKS_SEC + frac_ticks


def ticks_to_local_day(ticks):
    return _dt.datetime.fromtimestamp((ticks - TICKS_EPOCH) / TICKS_SEC).strftime("%Y-%m-%d")


def ticks_to_iso(ticks):
    return _dt.datetime.fromtimestamp((ticks - TICKS_EPOCH) / TICKS_SEC, _dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f") + "+00:00"


def u16len(s):
    """Length in UTF-16 code units, like .NET String.Length."""
    return len(s.encode("utf-16-le", "surrogatepass")) // 2


def u16cut(s, n):
    """First n UTF-16 code units, like .NET Substring(0, n)."""
    b = s.encode("utf-16-le", "surrogatepass")
    if len(b) <= 2 * n:
        return s
    return b[: 2 * n].decode("utf-16-le", "surrogatepass")


def net_round(x, digits=0):
    """Math.Round / [int] cast: round half to even."""
    return round(x, digits) if digits else int(round(x))


def _files_signature(paths):
    count = total_bytes = max_ns = 0
    for p in paths:
        try:
            st = os.stat(p)
        except OSError:
            continue
        count += 1
        total_bytes += st.st_size
        ns = getattr(st, "st_mtime_ns", int(st.st_mtime * 1000000000))
        if ns > max_ns:
            max_ns = ns
    return "%d|%d|%d" % (count, total_bytes, max_ns)


def _walk_files(root, suffixes):
    if not os.path.isdir(root):
        return []
    return [os.path.join(dp, n) for dp, _, names in os.walk(root) for n in names if n.endswith(suffixes)]


def source_signature(sources):
    """Fast metadata signature of the logs of the switched-on sources; avoids parsing/HTTP when unchanged."""
    parts = []
    for src in sources:
        if src == "claude-code":
            files = _walk_files(projects_dir(), (".jsonl",))
        elif src == "codex":
            files = _walk_files(codex_dir(), (".jsonl", ".jsonl.zst"))
        elif src == "antigravity":
            files = [p for p in _walk_files(source_path("antigravity"), ("transcript.jsonl",))
                     if os.path.basename(p) == "transcript.jsonl"]
        elif src == "cursor":
            files = [cursor_db() + x for x in ("", "-wal", "-shm")]
        else:
            continue
        parts.append(src + ":" + _files_signature(files))
    return ";".join(sorted(parts))


def anon_project_name(name, projects):
    if name in projects:
        return projects[name]
    anon = "projekt-" + hashlib.sha256(name.encode("utf-8")).hexdigest()[:8]
    projects[name] = anon
    return anon


def utc_day_from_ms(ms):
    return (_dt.datetime(1970, 1, 1, tzinfo=_dt.timezone.utc) + _dt.timedelta(milliseconds=ms)).strftime("%Y-%m-%d")


def compute_day_digests(turn_list):
    by_day = {}
    for o in turn_list:
        src = str(o.get("src") or "claude-code")
        s_ms = (parse_ticks(o["s"]) - TICKS_EPOCH) // 10000
        e_ms = (parse_ticks(o["e"]) - TICKS_EPOCH) // 10000
        day = utc_day_from_ms(s_ms)
        p_raw = str(o.get("p") or "")
        p_val = u16cut(p_raw, 120) if u16len(p_raw) > 120 else p_raw
        x_len = min(u16len(o["x"]), 1000) if isinstance(o.get("x"), str) else 0
        tw_len = min(u16len(o["tw"]), 4000) if isinstance(o.get("tw"), str) else 0
        line = "%s|%s|%d|%d|%d|%d|%d|%d|%d|%d|%s|%d|%d" % (
            src, o["sid"], s_ms, e_ms,
            int(o.get("o") or 0), int(o.get("in") or 0), int(o.get("cr") or 0), int(o.get("cw") or 0),
            int(o.get("a") or 0), int(o.get("k") or 0), p_val, x_len, tw_len,
        )
        by_day.setdefault(day, []).append(line)
    out = {}
    for day, lines in by_day.items():
        lines.sort()
        out[day] = hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()[:16]
    return out


# ----------------------------------------------------------------------------------------------
# Messages (Polish / English, from the language of the site you downloaded the agent from)
# ----------------------------------------------------------------------------------------------
LANG = "pl"
MSG = {
    "no_key": ("Brak adresu strony albo klucza API. Pobierz webhook ponownie ze strony (zakładka Webhook).",
               "No site address or API key. Download the webhook again from the site (Webhook page)."),
    "no_source": ("Żadne obsługiwane źródło danych nie jest włączone (sources). Nic do wysłania.",
                  "No supported data source is switched on (sources). Nothing to send."),
    "no_projects": ("Nie ma jeszcze danych {} ({}). Wyślę je, gdy się pojawią.",
                    "No {} data yet ({}). It will be sent once it appears."),
    "source_fail": ("Nie udało się odczytać danych {}: {} - pomijam to źródło.",
                    "Could not read the {} data: {} - skipping this source."),
    "per_source": ("Prompty według źródła: {}", "Prompts by source: {}"),
    "sent": ("Wysłano {} z {} promptów: przyjęte {}", "Sent {} of {} prompts: accepted {}"),
    "rejected": (", odrzucone {}", ", rejected {}"),
    "key_401": ("Serwer nie przyjął klucza API (401). Na stronie wygenerowano nowy klucz: pobierz webhook ponownie (zakładka Webhook).",
                "The server did not accept the API key (401). A new key was generated on the site: download the webhook again (Webhook page)."),
    "send_fail": ("Nie udało się wysłać danych na {} ({}).", "Could not send the data to {} ({})."),
    "ssl_hint": (" Na macOS z Pythonem z python.org uruchom raz 'Install Certificates.command' z folderu Python w Aplikacjach.",
                 " On macOS with Python from python.org, run 'Install Certificates.command' from the Python folder in Applications once."),
    "report": ("Raport: {}/dashboard", "Report: {}/dashboard"),
    "error": ("BŁĄD: {}", "ERROR: {}"),
    "prices_fail": ("Nie udało się pobrać cennika ({}) - używam zapisanych cen.", "Could not download the price list ({}) - using the saved prices."),
    "unknown_models": ("Brak ceny dla modeli: {}", "No price for models: {}"),
    "no_local_changes": ("Brak zmian lokalnych w transkryptach — pomijam wysyłkę.",
                         "No local transcript changes — skipping upload."),
    "already_on_server": ("Dane już są na serwerze (pominięto {} niezmienionych dni) — pomijam wysyłkę.",
                          "Data already up to date on the server ({} unchanged days skipped) — skipping upload."),
    "no_new_turns": ("Brak nowych lub zmienionych promptów — pomijam zapytanie HTTP.",
                     "No new or changed prompts — skipping HTTP request."),
    "skipped_unchanged": (" (bez zmian {})", " ({} unchanged)"),
}


def t(key, *a):
    s = MSG[key][1 if LANG == "en" else 0]
    return s.format(*a) if a else s


# ----------------------------------------------------------------------------------------------
# 1. Parsing transcripts (port of ConvertTo-Event / Read-Transcript in build-report.ps1)
# ----------------------------------------------------------------------------------------------
def blocks(content, typ):
    if content is None or isinstance(content, str) or not isinstance(content, list):
        return []
    return [b for b in content if isinstance(b, dict) and b.get("type") == typ]


def get_text(content):
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    return "\n".join("" if b.get("text") is None else str(b.get("text")) for b in blocks(content, "text"))


def as_int(v):
    if v is None or isinstance(v, bool):
        return int(bool(v)) if isinstance(v, bool) else 0
    if isinstance(v, (int, float)):
        return net_round(v)
    try:
        return net_round(float(v))
    except ValueError:
        return 0


def as_str(v):
    if v is None:
        return ""
    if isinstance(v, bool):
        return "True" if v else "False"
    return str(v)


_RX_IDE = re.compile(r"<(ide_[a-z_]+|system-reminder)>.*?</\1>", re.S)


def to_event(line, dir_name):
    is_a = '"type":"assistant"' in line
    if not is_a:
        if '"type":"user"' not in line:
            return None
        if '"type":"tool_result"' in line:
            return None
    try:
        d = json.loads(line)
    except ValueError:
        return None
    if not isinstance(d, dict):
        return None
    typ = d.get("type")
    if typ not in ("user", "assistant"):
        return None
    side = d.get("isSidechain") is True
    if side and typ != "assistant":
        return None
    uuid, ts, sid = as_str(d.get("uuid")), as_str(d.get("timestamp")), as_str(d.get("sessionId"))
    if not uuid or not ts or not sid:
        return None
    msg = d.get("message")
    if not isinstance(msg, dict):
        return None
    try:
        ticks = parse_ticks(ts)
    except ValueError:
        return None
    ev = {"U": uuid, "Sid": sid, "T": ticks, "Ts": ts}

    if typ == "user":
        content = msg.get("content")
        if blocks(content, "tool_result"):
            return None
        text = get_text(content)
        origin = d.get("origin")
        if text.startswith("[Request interrupted"):
            kind = "interrupt"
        elif isinstance(origin, dict):
            kind = "prompt" if origin.get("kind") == "human" else "other"
        elif d.get("isMeta") or d.get("isCompactSummary") or text.startswith("<local-command") \
                or text.startswith("<system-reminder") or text.startswith("Caveat:"):
            kind = "other"
        else:
            kind = "prompt"
        if kind == "other":
            return None
        ev["K"] = kind
        if kind == "interrupt" and "for tool use" in text:
            ev["IT"] = "tool"
        if kind == "prompt":
            ev["Text"] = _RX_IDE.sub("", text).strip()
            ev["Img"] = len(blocks(content, "image"))
            ev["Cwd"] = as_str(d.get("cwd"))
            ev["Dir"] = dir_name
    else:
        ev["K"] = "sub" if side else "assistant"
        ev["Mid"] = as_str(msg.get("id"))
        u = msg.get("usage")
        inp = cr = cw5 = cw1 = out = 0
        if isinstance(u, dict):
            out, inp, cr = u.get("output_tokens"), u.get("input_tokens"), u.get("cache_read_input_tokens")
            cc = u.get("cache_creation")
            if isinstance(cc, dict):
                cw5, cw1 = cc.get("ephemeral_5m_input_tokens"), cc.get("ephemeral_1h_input_tokens")
            else:
                cw5 = u.get("cache_creation_input_tokens")
        ev["Out"], ev["In"], ev["CR"], ev["CW5"], ev["CW1"] = as_int(out), as_int(inp), as_int(cr), as_int(cw5), as_int(cw1)
        ev["Model"] = as_str(msg.get("model"))
        if d.get("isApiErrorMessage") is True or (ev["Model"] == "<synthetic>" and get_text(msg.get("content")).startswith("API Error")):
            ev["Err"] = True
        if not side:
            ev["Tools"] = len(blocks(msg.get("content"), "tool_use"))
    return ev


def read_transcript(path, offset, dir_name, events):
    """Reads from offset up to the last complete line; a line still being written is left for next time."""
    with open(path, "rb") as f:
        f.seek(offset)
        buf = f.read()
    if not buf:
        return offset
    last_nl = buf.rfind(b"\n")
    if last_nl < 0:
        return offset
    text = buf[: last_nl + 1].decode("utf-8", "replace")
    for line in text.split("\n"):
        if len(line) < 2:
            continue
        ev = to_event(line.rstrip("\r"), dir_name)
        if ev is not None:
            events.append(ev)
    return offset + last_nl + 1


# ----------------------------------------------------------------------------------------------
# 1b. Source adapters (ports of agent/windows/sources/source-*.ps1)
#     Each reads its tool's logs incrementally (own cache in cache/) and returns (files, events):
#     events in the shared shape (U, Sid, T, Ts, K = prompt | assistant | sub | interrupt, ...).
#     The core tags them with the source, so ids of different tools never collide.
# ----------------------------------------------------------------------------------------------
def read_new_lines(path, offset):
    """Lines from offset up to the last complete one -> (lines, new offset); a line still being written waits."""
    with open(path, "rb") as f:
        f.seek(offset)
        buf = f.read()
    last_nl = buf.rfind(b"\n")
    if last_nl < 0:
        return [], offset
    text = buf[: last_nl + 1].decode("utf-8", "replace")
    return [l.rstrip("\r") for l in text.split("\n")[:-1]], offset + last_nl + 1


def load_file_cache(path, version, full):
    c = read_json(path, {})
    if not full and isinstance(c, dict) and c.get("v") == version and isinstance(c.get("files"), dict):
        return c["files"]
    return {}


def cached_events(files):
    return [ev for key in sorted(files.keys(), key=lambda s: s.lower()) for ev in files[key]["ev"]]


def to_float(v):
    if isinstance(v, bool) or v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def sqlite_rows(db, sql):
    """Rows of a query on a database another program may hold open: read-only; on a lock, a copy."""
    import sqlite3   # standard library, but left out of some minimal Python builds: only needed here
    from urllib.request import pathname2url

    def query(p):
        con = sqlite3.connect("file:%s?mode=ro" % pathname2url(p), uri=True, timeout=5)
        try:
            return con.execute(sql).fetchall()
        finally:
            con.close()
    try:
        return query(db)
    except sqlite3.Error:
        tmp = tempfile.mkdtemp(prefix="hwai-")
        try:
            copy = os.path.join(tmp, os.path.basename(db))
            shutil.copyfile(db, copy)
            for ext in ("-wal", "-shm"):
                if os.path.exists(db + ext):
                    shutil.copyfile(db + ext, copy + ext)
            return query(copy)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


# --- claude-code: ~/.claude/projects/**/*.jsonl (cache/events.json, same file as before) ---
def read_claude_code(cache_dir, full):
    """The cache keeps events of transcripts Claude Code has since deleted, so the history is not lost."""
    cache_path = os.path.join(cache_dir, "events.json")
    cache = read_json(cache_path, {})
    cache_files, legacy = {}, None
    if isinstance(cache, dict) and isinstance(cache.get("files"), dict):
        if not full and cache.get("v") == CACHE_VERSION:
            cache_files = cache["files"]
        else:
            legacy = cache["files"]
    found = _walk_files(projects_dir(), (".jsonl",))
    for path in found:
        try:
            ln = os.path.getsize(path)
        except OSError:
            continue
        entry = cache_files.get(path)
        if entry and int(entry["len"]) == ln:
            continue
        events, offset = [], 0
        if entry and int(entry["off"]) <= ln:
            offset = int(entry["off"])
            events = list(entry["ev"])
        try:
            new_off = read_transcript(path, offset, os.path.basename(os.path.dirname(path)), events)
        except OSError:
            continue
        cache_files[path] = {"off": new_off, "len": ln, "ev": events}
    if legacy:
        on_disk = set(found)
        for k, v in legacy.items():
            if k not in on_disk and k not in cache_files:
                cache_files[k] = v
    write_json(cache_path, {"v": CACHE_VERSION, "files": cache_files})
    return len(cache_files), cached_events(cache_files)


# --- codex: ~/.codex/sessions/**/*.jsonl and older *.jsonl.zst archives (cache/codex.json) ---
_RX_CODEX_CTX = re.compile(r"<(environment_context|permissions instructions|collaboration_mode|turn_aborted|user_instructions)>.*?</\1>", re.S | re.I)


def codex_text(content):
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        return ""
    return "\n".join(str(b["text"]) for b in content if isinstance(b, dict) and b.get("text"))


def codex_clean(text):
    return _RX_CODEX_CTX.sub("", text or "").strip()


def parse_codex_lines(lines, st, events, fallback_sid):
    sid = st.get("sid") or fallback_sid
    cwd, model, tot = st.get("cwd") or "", st.get("model") or "", st.get("tot") or ""
    explicit, idx = bool(st.get("exp")), int(st.get("idx") or 0)
    for line in lines:
        idx += 1
        if len(line) < 2:
            continue
        try:
            d = json.loads(line)
        except ValueError:
            continue
        if not isinstance(d, dict):
            continue
        ts = as_str(d.get("timestamp"))
        if not ts:
            continue
        try:
            ticks = parse_ticks(ts)
        except ValueError:
            continue
        typ, p = d.get("type"), d.get("payload")
        if not isinstance(p, dict):
            continue
        if typ == "session_meta":
            if p.get("session_id"):
                sid = as_str(p["session_id"])
            elif p.get("id"):
                sid = as_str(p["id"])
            if p.get("cwd"):
                cwd = as_str(p["cwd"])
            continue
        if typ == "turn_context":
            if p.get("model"):
                model = as_str(p["model"])
            if p.get("cwd"):
                cwd = as_str(p["cwd"])
            continue
        if not sid:
            continue
        ns = norm_sid(sid)
        base = {"Sid": ns, "T": ticks, "Ts": ts}
        pt = p.get("type")
        if typ == "event_msg":
            if pt == "user_message":
                txt = codex_clean(as_str(p.get("message")))
                if txt:
                    explicit = True
                    events.append(dict(base, U="%s:%d" % (ns, idx), K="prompt", Text=txt, Img=0, Cwd=cwd, Dir="codex"))
            elif pt == "task_started":
                explicit = False
            elif pt == "turn_aborted":
                events.append(dict(base, U="%s:%d" % (ns, idx), K="interrupt"))
            elif pt == "token_count":
                info = p.get("info")
                if not isinstance(info, dict):
                    continue
                total, last = info.get("total_token_usage"), info.get("last_token_usage")
                if not isinstance(last, dict):
                    continue
                if isinstance(total, dict):
                    # the same totals logged twice (Codex repeats the event): count once
                    sig = "|".join(as_str(total.get(k)) for k in ("input_tokens", "cached_input_tokens", "cache_write_input_tokens", "output_tokens"))
                    if sig == tot:
                        continue
                    tot = sig
                # last_token_usage is this step's delta (total_* is the running sum); input includes cached input
                cr = as_int(last.get("cached_input_tokens"))
                inp = max(0, as_int(last.get("input_tokens")) - cr)
                cw5 = as_int(last.get("cache_write_input_tokens"))
                out = as_int(last.get("output_tokens"))   # reasoning tokens are already in it
                if inp + cr + cw5 + out <= 0:
                    continue
                u = "%s:tok:%d" % (ns, idx)
                events.append(dict(base, U=u, K="assistant", Mid=u, In=inp, CR=cr, CW5=cw5, CW1=0, Out=out,
                                   Model=model or "codex", Tools=0))
        elif typ == "response_item":
            if pt == "message":
                if p.get("role") == "user" and not explicit:
                    txt = codex_clean(codex_text(p.get("content")))
                    if not txt or txt.startswith("# AGENTS.md"):
                        continue
                    explicit = True
                    events.append(dict(base, U="%s:%d" % (ns, idx), K="prompt", Text=txt, Img=0, Cwd=cwd, Dir="codex"))
            elif pt in ("function_call", "custom_tool_call"):
                events.append(dict(base, U="%s:tool:%d" % (ns, idx), K="assistant", Mid="", In=0, CR=0, CW5=0, CW1=0,
                                   Out=0, Model=model or "codex", Tools=1))
    st.update(sid=sid, cwd=cwd, model=model, tot=tot, exp=explicit, idx=idx)


def read_zst_lines(path):
    """An archived Codex session: Python 3.14+ decompresses it itself, older ones need the zstd command."""
    data = None
    try:
        from compression import zstd   # Python 3.14+
        with open(path, "rb") as f:
            data = zstd.decompress(f.read())
    except ImportError:
        exe = shutil.which("zstd")
        if exe:
            r = subprocess.run([exe, "-dc", path], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            if r.returncode == 0:
                data = r.stdout
    except Exception:   # noqa: BLE001 - a broken archive: skip it
        return None
    if data is None:
        return None
    return [l.rstrip("\r") for l in data.decode("utf-8", "replace").split("\n")]


def read_codex(cache_dir, full):
    cache_path = os.path.join(cache_dir, "codex.json")
    files = load_file_cache(cache_path, 1, full)
    for path in _walk_files(codex_dir(), (".jsonl", ".jsonl.zst")):
        try:
            ln = os.path.getsize(path)
        except OSError:
            continue
        entry = files.get(path)
        if entry and int(entry["len"]) == ln:
            continue
        name = os.path.splitext(os.path.basename(path))[0]
        fallback = re.sub(r"^rollout-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-", "", re.sub(r"\.jsonl$", "", name)) or "codex-session"
        st = {"sid": "", "cwd": "", "model": "", "tot": "", "exp": False, "idx": 0}
        events = []
        if path.endswith(".zst"):
            lines = read_zst_lines(path)
            if lines is None:
                continue   # no way to read it now: tried again next time
            parse_codex_lines(lines, st, events, fallback)
            files[path] = {"off": ln, "len": ln, "st": st, "ev": events}
            continue
        offset = 0
        if entry and int(entry["off"]) <= ln:
            offset = int(entry["off"])
            events = list(entry["ev"])
            if isinstance(entry.get("st"), dict):
                st.update(entry["st"])
        try:
            lines, offset = read_new_lines(path, offset)
        except OSError:
            continue
        parse_codex_lines(lines, st, events, fallback)
        files[path] = {"off": offset, "len": ln, "st": st, "ev": events}
    write_json(cache_path, {"v": 1, "files": files})
    return len(files), cached_events(files)


# --- antigravity: ~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl (cache/antigravity.json) ---
def antigravity_workspaces():
    """{conversation id: workspace folder} from conversation_summaries.db, when it is there."""
    db = os.path.join(antigravity_dir(), "conversation_summaries.db")
    if not os.path.isfile(db):
        return {}
    try:
        rows = sqlite_rows(db, "SELECT conversation_id, workspace_uris FROM conversation_summaries")
    except Exception:   # noqa: BLE001 - optional: projects fall back to the conversation id
        return {}
    from urllib.parse import unquote
    out = {}
    for cid, raw in rows:
        if not cid or not raw:
            continue
        try:
            uris = json.loads(raw)
        except (TypeError, ValueError):
            continue
        if isinstance(uris, list) and uris:
            out[str(cid)] = re.sub(r"^file://", "", unquote(str(uris[0])))
    return out


def to_agy_event(line, sid, cwd, dir_fallback):
    try:
        d = json.loads(line)
    except ValueError:
        return None
    if not isinstance(d, dict):
        return None
    ts = as_str(d.get("created_at"))
    if not ts:
        return None
    try:
        ticks = parse_ticks(ts)
    except ValueError:
        return None
    step = as_str(d.get("step_index"))
    if not step:
        return None
    ev = {"U": "%s:%s" % (sid, step), "Sid": sid, "T": ticks, "Ts": ts}
    typ = d.get("type")
    if typ == "USER_INPUT":
        media = d.get("media")
        ev.update(K="prompt", Text=as_str(d.get("content")), Img=len(media) if isinstance(media, (list, dict)) else 0,
                  Cwd=cwd, Dir=dir_fallback)
        return ev
    if typ == "PLANNER_RESPONSE":
        calls = d.get("tool_calls")
        ev.update(K="assistant", Mid=ev["U"], In=as_int(d.get("input_tokens")), CR=as_int(d.get("cache_read_tokens")),
                  CW5=0, CW1=0, Out=as_int(d.get("output_tokens")), Model=as_str(d.get("model")),
                  Tools=len(calls) if isinstance(calls, (list, dict)) else 0)
        if as_str(d.get("status")) == "ERROR":
            ev["Err"] = True
        return ev
    return None


def read_antigravity(cache_dir, full):
    cache_path = os.path.join(cache_dir, "antigravity.json")
    files = load_file_cache(cache_path, 1, full)
    brain = source_path("antigravity")
    found = []
    if os.path.isdir(brain):
        for conv in sorted(os.listdir(brain)):
            tp = os.path.join(brain, conv, ".system_generated", "logs", "transcript.jsonl")
            if os.path.isfile(tp):
                found.append((conv, tp))
    ws = antigravity_workspaces() if found else {}
    for conv, path in found:
        try:
            ln = os.path.getsize(path)
        except OSError:
            continue
        entry = files.get(path)
        if entry and int(entry["len"]) == ln:
            continue
        ns = norm_sid(conv)
        cwd = ws.get(conv, "")
        dir_fallback = re.split(r"[\\/]", cwd.rstrip("\\/"))[-1] if cwd else "antigravity-" + ns[:8]
        events, offset = [], 0
        if entry and int(entry["off"]) <= ln:
            offset = int(entry["off"])
            events = list(entry["ev"])
        try:
            lines, offset = read_new_lines(path, offset)
        except OSError:
            continue
        for line in lines:
            if len(line) < 2:
                continue
            ev = to_agy_event(line, ns, cwd, dir_fallback)
            if ev is not None:
                events.append(ev)
        files[path] = {"off": offset, "len": ln, "ev": events}
    write_json(cache_path, {"v": 1, "files": files})
    return len(files), cached_events(files)


# --- cursor: Cursor/User/globalStorage/state.vscdb, SQLite (cache/cursor.json) ---
def cursor_ts(d, fallback_ms):
    """(ticks, ISO) of a Cursor message: its timing info, else createdAt, else the conversation start + order."""
    def from_ms(ms):
        ticks = TICKS_EPOCH + int(round(ms)) * 10000
        return ticks, ticks_to_iso(ticks)
    ti = d.get("timingInfo")
    if isinstance(ti, dict):
        for k in ("clientEndTime", "clientSettleTime", "clientRpcSendTime"):
            v = to_float(ti.get(k))
            if v and v > 1e12:
                return from_ms(v)
    raw = d.get("createdAt")
    if isinstance(raw, (int, float)) and not isinstance(raw, bool) and raw > 1e12:
        return from_ms(raw)
    if isinstance(raw, str) and raw:
        try:
            ticks = parse_ticks(raw)
            return ticks, ticks_to_iso(ticks)
        except ValueError:
            pass
    if fallback_ms > 1e12:
        return from_ms(fallback_ms)
    return None


def read_cursor(cache_dir, full):
    db = cursor_db()
    if not os.path.isfile(db):
        return 0, []
    cache_path = os.path.join(cache_dir, "cursor.json")
    st = os.stat(db)
    wal = os.path.getsize(db + "-wal") if os.path.exists(db + "-wal") else 0
    sig = "%d|%d|%d" % (st.st_size, getattr(st, "st_mtime_ns", int(st.st_mtime * 1e9)), wal)
    if not full:
        c = read_json(cache_path, {})
        if isinstance(c, dict) and c.get("v") == 1 and c.get("sig") == sig and c.get("ev"):
            return 1, list(c["ev"])
    rows = sqlite_rows(db, "SELECT key, value FROM cursorDiskKV WHERE (key LIKE 'composerData:%' OR key LIKE 'bubbleId:%') AND value IS NOT NULL")
    composers, bubbles = {}, []
    for k, v in rows:
        if isinstance(v, bytes):
            v = v.decode("utf-8", "replace")
        if not v:
            continue
        try:
            d = json.loads(v)
        except (TypeError, ValueError):
            continue
        if not isinstance(d, dict):
            continue
        k = str(k)
        if k.startswith("composerData:"):
            composers[k[13:]] = to_float(d.get("createdAt")) or 0
        elif k.startswith("bubbleId:"):
            parts = k.split(":")
            if len(parts) >= 3:
                bubbles.append((parts[1], parts[2], d))
    events, seq = [], {}
    for cid, bid, d in bubbles:
        btype = as_int(d.get("type"))
        if btype not in (1, 2):   # 1 = you, 2 = the assistant
            continue
        seq[cid] = seq.get(cid, 0) + 1
        created = composers.get(cid, 0)
        when = cursor_ts(d, created + seq[cid] * 1000 if created else 0)
        if when is None:
            continue
        ns = norm_sid(cid)
        ev = {"U": "%s:%s" % (ns, bid), "Sid": ns, "T": when[0], "Ts": when[1]}
        if btype == 1:
            txt = as_str(d.get("text"))
            if not txt and d.get("richText"):
                txt = as_str(d["richText"])
            ev.update(K="prompt", Text=txt, Img=0, Cwd="", Dir="cursor")
        else:
            tc, mi = d.get("tokenCount"), d.get("modelInfo")
            tc = tc if isinstance(tc, dict) else {}
            model = as_str(mi.get("modelName")) if isinstance(mi, dict) else ""
            # Cursor can log 0 tokens (cloud-side requests): the prompt and its time still count
            ev.update(K="assistant", Mid=as_str(d.get("usageUuid")) or ev["U"], In=as_int(tc.get("inputTokens")), CR=0,
                      CW5=0, CW1=0, Out=as_int(tc.get("outputTokens")), Model=model or "cursor", Tools=0)
        events.append(ev)
    write_json(cache_path, {"v": 1, "sig": sig, "ev": events})
    return 1, events


ADAPTERS = {"claude-code": read_claude_code, "codex": read_codex, "antigravity": read_antigravity, "cursor": read_cursor}


# ----------------------------------------------------------------------------------------------
# 2. Prices (ceny.json: history per model, refreshed once a day from LiteLLM; "override" wins)
# ----------------------------------------------------------------------------------------------
def price_entry(src):
    if not isinstance(src, dict):
        return None

    def get(k):
        v = src.get(k)
        return round(float(v) * 1e6, 6) if isinstance(v, (int, float)) and not isinstance(v, bool) else None

    pin, pout = get("input_cost_per_token"), get("output_cost_per_token")
    if pin is None or pout is None:
        return None
    p = {"in": pin, "out": pout}
    x = get("cache_read_input_token_cost"); p["cr"] = x if x is not None else pin * 0.1
    x = get("cache_creation_input_token_cost"); p["cw5"] = x if x is not None else pin * 1.25
    x = get("cache_creation_input_token_cost_above_1hr"); p["cw1"] = x if x is not None else pin * 2
    tier = [k for k in src if re.match(r"^input_cost_per_token_above_(\d+)k_tokens$", k)]
    if tier:
        n = re.search(r"_above_(\d+)k_", tier[0]).group(1)
        tin = get(tier[0]); r = tin / pin
        p["prog"] = int(n) * 1000
        p["pin"] = tin
        x = get("output_cost_per_token_above_%sk_tokens" % n); p["pout"] = x if x is not None else pout * r
        x = get("cache_read_input_token_cost_above_%sk_tokens" % n); p["pcr"] = x if x is not None else p["cr"] * r
        x = get("cache_creation_input_token_cost_above_%sk_tokens" % n); p["pcw5"] = x if x is not None else p["cw5"] * r
        x = get("cache_creation_input_token_cost_above_1hr_above_%sk_tokens" % n); p["pcw1"] = x if x is not None else p["cw1"] * r
    return p


def same_price(a, b):
    for k in ("in", "out", "cr", "cw5", "cw1", "prog", "pin", "pout", "pcr", "pcw5", "pcw1"):
        if abs(float(a.get(k, -1)) - float(b.get(k, -1))) > 1e-9:
            return False
    return True


def format_price_store(store):
    def line(d):
        parts = []
        if "od" in d:
            parts.append('"od": ' + json.dumps(str(d["od"])))
        parts += [json.dumps(str(k)) + ": " + json.dumps(v) for k, v in d.items() if k != "od"]
        return "{ " + ", ".join(parts) + " }"
    out = ["{"]
    for k in ("_opis", "zrodlo", "sprawdzono", "zakres"):
        if k in store:
            out.append("  %s: %s," % (json.dumps(k), json.dumps(str(store[k]), ensure_ascii=False)))
    ov = list(store.get("override", {}).keys())
    if ov:
        out.append('  "override": {')
        for i, k in enumerate(ov):
            v = store["override"][k]
            txt = line(v) if isinstance(v, dict) else json.dumps(v, ensure_ascii=False)
            out.append("    %s: %s%s" % (json.dumps(k), txt, "," if i < len(ov) - 1 else ""))
        out.append("  },")
    else:
        out.append('  "override": {},')
    out.append('  "historia": {')
    names = sorted(store.get("historia", {}).keys())
    for i, n in enumerate(names):
        out.append("    %s: [" % json.dumps(n))
        hist = store["historia"][n]
        for j, h in enumerate(hist):
            out.append("      " + line(h) + ("," if j < len(hist) - 1 else ""))
        out.append("    ]" + ("," if i < len(names) - 1 else ""))
    out.append("  }")
    return "\n".join(out) + "\n}"


def update_prices(path, no_update, log):
    store = read_json(path)
    if not isinstance(store, dict):
        store = {}
    store["_opis"] = ("Ceny USD za milion tokenow (in = wejscie, out = wyjscie, cr = odczyt cache, cw5/cw1 = zapis cache 5 min/1 h; "
                      "prog/p* = ceny powyzej progu tokenow w zapytaniu). \"historia\" aktualizuje skrypt raz dziennie z publicznego cennika LiteLLM; "
                      "\"override\" edytujesz recznie - ma pierwszenstwo, np. {\"claude-opus-4-7\": {\"in\": 5, \"out\": 25}}.")
    for k in ("override", "historia"):
        if not isinstance(store.get(k), dict):
            store[k] = {}
    today = _dt.date.today().strftime("%Y-%m-%d")
    status = "zapisane"
    if no_update:
        status = "zapisane (-NoPriceUpdate)"
    elif str(store.get("sprawdzono", "")) == today and str(store.get("zakres", "")) == "multi-v1":
        status = "pobrane dzisiaj"
    else:
        try:
            with urllib.request.urlopen(urllib.request.Request(PRICE_URL, headers={"User-Agent": APP}), timeout=30) as r:
                src = json.loads(r.read().decode("utf-8"))
            changed = 0
            for name, entry in src.items():
                if (not re.match(r"^(?:(?:claude|gpt|codex|gemini)-[a-z0-9.-]+|o[134](?:-[a-z0-9.-]+)?)$", name)) or "latest" in name:
                    continue
                p = price_entry(entry)
                if not p:
                    continue
                hist = list(store["historia"].get(name, []))
                if hist and same_price(hist[-1], p):
                    continue
                p = dict([("od", today)] + list(p.items()))
                hist.append(p)
                store["historia"][name] = hist
                changed += 1
            store["zrodlo"] = PRICE_URL
            store["sprawdzono"] = today
            store["zakres"] = "multi-v1"
            status = "pobrane dzisiaj (nowe/zmienione ceny: %d)" % changed
            write_json(path, None, format_price_store(store))
        except Exception as e:  # noqa: BLE001 - any network / parse problem: keep the saved prices
            log(t("prices_fail", e))
            status = "zapisane (pobieranie nie powiodlo sie)"
    if not os.path.exists(path):
        write_json(path, None, format_price_store(store))

    table = {}
    for name, hist in store["historia"].items():
        table[name] = sorted(hist, key=lambda e: str(e.get("od", "")))
    for name, ov in store["override"].items():
        if name.startswith("_") or not isinstance(ov, dict):
            continue
        if name not in table:
            if not ("in" in ov and "out" in ov):
                continue
            table[name] = [{"od": "0000-00-00"}]
        merged = []
        for e in table[name]:
            m = dict(e); m.update(ov)
            for k, f in (("cr", 0.1), ("cw5", 1.25), ("cw1", 2)):
                if k not in m:
                    m[k] = float(m["in"]) * f
            merged.append(m)
        table[name] = merged
    return {"table": table, "status": status, "checked": str(store.get("sprawdzono", ""))}


class Pricer:
    def __init__(self, prices):
        self.table = prices["table"]
        self.memo = {}
        self.unknown = []

    def alias(self, model):
        """The price-list name of a model (Resolve-PriceAlias in build-report.ps1); None when unknown."""
        tb = self.table
        if model in tb:
            return model
        for rx in (r"-\d{8}$", r"-(low|medium|high)$"):   # dated id, reasoning effort
            m = re.sub(rx, "", model, flags=re.I)
            if m in tb:
                return m
        if model.lower() == "codex-auto-review" or re.match(r"^gpt-5\.\d+-codex$", model, re.I):
            return "gpt-5-codex"
        if re.match(r"^gemini-3\.8-flash", model, re.I):
            return "gemini-3.7-flash"
        if re.match(r"^gemini-4-hydrogen", model, re.I):
            return "gemini-3.1-pro-preview"
        if model.lower() == "cursor":
            return "claude-sonnet-4-5"
        return None

    def vector(self, model, ticks):
        key = model + "|" + str(ticks // TICKS_DAY)
        if key in self.memo:
            return self.memo[key]
        # local models (Ollama / LM Studio tags with ':' or open-weight names) cost nothing
        if ":" in model or re.match(r"^(qwen|llama|ollama|mistral|phi-)", model, re.I):
            self.memo[key] = [0.0] * 11
            return self.memo[key]
        day = ticks_to_local_day(ticks)
        name = self.alias(model)
        lst = self.table.get(name) if name else None
        v = None
        if lst:
            p = lst[0]
            for e in lst:
                if str(e.get("od", "")) <= day:
                    p = e
            v = [float(p[k]) for k in ("in", "out", "cr", "cw5", "cw1")] + [0.0] * 6
            if "prog" in p:
                v[5] = float(p["prog"])
                for i, k in enumerate(("in", "out", "cr", "cw5", "cw1")):
                    v[6 + i] = float(p["p" + k]) if ("p" + k) in p else float(p[k])
        self.memo[key] = v
        return v


# ----------------------------------------------------------------------------------------------
# 3. Turns: prompt -> last assistant reply before the next prompt (port of build-report.ps1 step 2)
# ----------------------------------------------------------------------------------------------
_RX_WORD = re.compile(r"\S+")
_RX_NOISE = re.compile(r"<pasted_content\b[^>]*>.*?(</pasted_content\b[^>]*>|$)|```.*?(```|$)|`[^`]*`|https?://\S+|\S*[\\/]\S*|<[^>]+>", re.S)
_L = r"[^\W\d_]"   # a letter (\p{L})
_RX_TOK = re.compile(_L + r"+(?:['’\-]" + _L + r"+)*")
_RX_PASTE = re.compile(r"<pasted_content\b[^>]*>(.*?)(</pasted_content\b[^>]*>|$)", re.S)
MAX_WORDS = 300


def excerpt(text, mx):
    m = re.search(r"<command-name>([^<]*)</command-name>", text)
    if m:
        a = re.search(r"<command-args>([^<]*)</command-args>", text)
        text = m.group(1) + " " + (a.group(1) if a else "")
    x = re.sub(r"\s+", " ", text).strip()
    if u16len(x) > mx:
        x = u16cut(x, mx) + "…"
    return x


def prompt_words(text):
    own = _RX_NOISE.sub(" ", text).lower()
    return " ".join(m.group(0) for m in list(_RX_TOK.finditer(own))[:MAX_WORDS])


def project_of(c):
    if c["Cwd"]:
        parts = re.split(r"[\\/]", c["Cwd"].rstrip("\\/"))
        return parts[-1] if parts else ""
    return c["Dir"]


def close_turn(c):
    text = c["Text"]
    if c["LastT"] < c["StartT"]:   # an interrupt logged before the prompt (clock skew)
        c["LastT"], c["EndTs"] = c["StartT"], c["Ts"]
    o = {"src": c["Src"], "s": c["Ts"], "e": c["EndTs"], "p": project_of(c), "sid": norm_sid(c["Sid"]), "c": u16len(text),
         "w": len(_RX_WORD.findall(text)), "img": c["Img"], "o": c["Out"], "t": c["Tools"], "r": c["Replies"],
         "i": bool(c["Int"]), "x": excerpt(text, EXCERPT_LENGTH)}
    m = re.search(r"<command-name>/?([^<]*)</command-name>", text)
    if m:
        o["cmd"] = "/" + m.group(1).strip()
    else:
        o["tw"] = prompt_words(text)
        if "?" in _RX_NOISE.sub(" ", text):
            o["q"] = True
    if "<pasted_content" in text:
        o["pst"] = True
    models = c["Models"]
    o["m"] = "".join(models.keys()) if len(models) <= 1 else ", ".join(k for k, _ in sorted(models.items(), key=lambda kv: -kv[1]))
    c["Segs"].append((c["SegStart"], c["LastT"]))
    active = 0.0
    segs = []
    for a, b in c["Segs"]:
        active += (b - a) / 1e7
        segs.append([net_round((a - c["StartT"]) / 1e7), net_round((b - c["StartT"]) / 1e7)])
    o["a"] = net_round(active)
    if len(segs) > 1:
        o["g"] = segs
    o["in"], o["cr"], o["cw"] = c["In"], c["CR"], c["CW"]
    o["h2o"] = net_round(c["H2O"], 4)
    o["usd"] = net_round(c["Usd"] + c["SubUsd"], 4)
    if c["SubUsd"] > 0:
        o["usds"] = net_round(c["SubUsd"], 4)
    if c["Unk"]:
        o["cu"] = True
    return o


def load_rules(rules):
    fl = re.I
    return {
        "confirm": re.compile(str(rules["potwierdzenie"]), fl),
        "rules": [{"name": str(r["nazwa"]), "rx": re.compile(str(r["wzorzec"]), fl),
                   "paste": re.compile(str(r["wklejka"]), fl) if r.get("wklejka") else None,
                   "skip": bool(r.get("pomijajPoPotwierdzeniu"))} for r in rules["reguly"]],
        "window": int(rules["oknoMinut"]) * 60 * TICKS_SEC,
        "minutes": int(rules["oknoMinut"]),
    }


def set_corrections(lst, R):
    for i, cur in enumerate(lst):
        o = cur["O"]
        nxt = lst[i + 1] if i + 1 < len(lst) else None
        k, kr = 0, ""
        if o["i"]:
            k, kr = 2, ("zatrzymane przy narzędziu" if cur["IntTool"] else "przerwanie (Esc)")
        elif cur["ApiErr"]:
            k, kr = 2, "błąd API"
        elif o["r"] == 0 and nxt and "<command-name>" not in cur["Text"]:
            k, kr = 2, "brak odpowiedzi"
        elif nxt and (nxt["StartT"] - cur["EndT"]) <= R["window"]:
            own = _RX_PASTE.sub(" ", nxt["Text"]).strip()
            if u16len(own) > 400:
                own = u16cut(own, 400)
            pasted = "\n".join(m.group(1) for m in _RX_PASTE.finditer(nxt["Text"]))
            confirm = bool(R["confirm"].search(own))
            for r in R["rules"]:
                if confirm and r["skip"]:
                    continue
                if r["rx"].search(own) or (r["paste"] and pasted and r["paste"].search(pasted)):
                    k, kr = 1, r["name"]
                    break
        o["k"] = k
        if kr:
            o["kr"] = kr
        o["nx"] = nxt is not None


def compute(work, files_cfg, full=False, no_price_update=False, log=print, sources=("claude-code",)):
    """Runs the adapters of the given sources (incrementally, each with its own cache) and returns
    (turns, meta): the prompts of all sources together, each tagged with its source (src)."""
    rules = load_rules(json.loads(files_cfg["reguly.json"]))
    wj = json.loads(files_cfg["woda.json"])
    water = {"in": 20.0, "cw": 20.0, "cr": 2.0, "out": 100.0, "pool": 2500000.0}
    wf = wj.get("litryNaMilionTokenow")
    if isinstance(wf, dict):
        for k in ("in", "cw", "cr", "out"):
            if k in wf:
                water[k] = float(wf[k])
    w_in, w_cw, w_cr, w_out = water["in"] / 1e6, water["cw"] / 1e6, water["cr"] / 1e6, water["out"] / 1e6
    prices = update_prices(os.path.join(work, "ceny.json"), no_price_update, log)
    pricer = Pricer(prices)

    cache_dir = os.path.join(work, "cache")
    os.makedirs(cache_dir, exist_ok=True)

    # merge: dedupe (resumed sessions copy old entries into a new file), usage once per API message;
    # ids are kept apart per source, so two tools never collide
    seen_uuid, seen_msg, sessions = set(), set(), {}
    files_total, per_source = 0, {}
    for src in sources:
        try:
            n_files, src_events = ADAPTERS[src](cache_dir, full)
        except Exception as e:  # noqa: BLE001 - one unreadable tool must not stop the others
            log(t("source_fail", SOURCE_NAMES.get(src, src), e))
            continue
        files_total += n_files
        per_source[src] = 0
        for ev0 in src_events:
            ukey = src + "|" + str(ev0["U"])
            if ukey in seen_uuid:
                continue
            seen_uuid.add(ukey)
            ev = dict(ev0)
            ev["Src"] = src
            if ev["K"] in ("assistant", "sub"):
                mid = ev.get("Mid") or ""
                eff = bool(mid) and (src + "|" + mid) not in seen_msg
                if eff:
                    seen_msg.add(src + "|" + mid)
                ev["Eff"] = eff
                ev["EffOut"] = int(ev.get("Out", 0)) if eff else 0
                if not eff:
                    ev["Cost"] = 0.0
                elif "In" not in ev:
                    ev["Cost"] = None
                else:
                    tin, tcr, tc5, tc1, tout = ev["In"], ev["CR"], ev["CW5"], ev["CW1"], ev["Out"]
                    tok = tin + tcr + tc5 + tc1
                    if tok + tout == 0:
                        ev["Cost"] = 0.0
                    else:
                        pv = pricer.vector(ev["Model"], ev["T"])
                        if pv is None:
                            if ev["Model"] and not ev["Model"].startswith("<") and ev["Model"] not in pricer.unknown:
                                pricer.unknown.append(ev["Model"])
                            ev["Cost"] = None
                        else:
                            po = 6 if pv[5] > 0 and tok > pv[5] else 0
                            ev["Cost"] = (tin * pv[po] + tout * pv[po + 1] + tcr * pv[po + 2] + tc5 * pv[po + 3] + tc1 * pv[po + 4]) / 1e6
            sessions.setdefault((src, ev["Sid"]), []).append(ev)
            if ev["K"] == "prompt":
                per_source[src] += 1

    gap = IDLE_GAP_MINUTES * 60 * TICKS_SEC

    def water_of(e):
        if not e.get("Eff"):
            return 0.0
        return e["In"] * w_in + (e["CW5"] + e["CW1"]) * w_cw + e["CR"] * w_cr + e["Out"] * w_out

    turns = []
    for (src, sid), evs in sessions.items():
        order = sorted(range(len(evs)), key=lambda i: evs[i]["T"] + min(i, 9999))
        cur, sess = None, []

        def close(c):
            sess.append({"O": close_turn(c), "Text": c["Text"], "StartT": c["StartT"], "EndT": c["LastT"],
                         "ApiErr": c["ApiErr"], "IntTool": c["IntTool"]})

        for idx in order:
            e = evs[idx]
            k = e["K"]
            if k == "prompt":
                if cur:
                    close(cur)
                cur = {"Src": src, "Sid": sid, "Ts": e["Ts"], "EndTs": e["Ts"], "Text": e["Text"], "Img": e["Img"], "Cwd": e["Cwd"],
                       "Dir": e["Dir"], "Out": 0, "Tools": 0, "Replies": 0, "Int": False, "Models": {}, "In": 0, "CR": 0,
                       "CW": 0, "Usd": 0.0, "SubUsd": 0.0, "Unk": False, "H2O": 0.0, "ApiErr": False, "IntTool": False,
                       "StartT": e["T"], "SegStart": e["T"], "LastT": e["T"], "Segs": []}
            elif k == "assistant":
                if cur:
                    if e["T"] >= cur["LastT"]:   # a reply logged out of order does not move the turn's time
                        if e["T"] - cur["LastT"] > gap:
                            cur["Segs"].append((cur["SegStart"], cur["LastT"]))
                            cur["SegStart"] = e["T"]
                        cur["LastT"] = e["T"]
                        cur["EndTs"] = e["Ts"]
                    cur["Out"] += e["EffOut"]
                    cur["Tools"] += e.get("Tools", 0)
                    cur["Replies"] += 1
                    if e["Eff"]:
                        cur["In"] += e["In"]; cur["CR"] += e["CR"]; cur["CW"] += e["CW5"] + e["CW1"]; cur["H2O"] += water_of(e)
                    if e["Cost"] is not None:
                        cur["Usd"] += e["Cost"]
                    elif not e["Model"].startswith("<"):
                        cur["Unk"] = True
                    if e.get("Err"):
                        cur["ApiErr"] = True
                    if e["Model"] and not e["Model"].startswith("<"):
                        cur["Models"][e["Model"]] = cur["Models"].get(e["Model"], 0) + 1
            elif k == "sub":
                if cur:
                    cur["H2O"] += water_of(e)
                    if e["Cost"] is not None:
                        cur["SubUsd"] += e["Cost"]
                    elif not e["Model"].startswith("<"):
                        cur["Unk"] = True
            elif k == "interrupt":
                if cur:
                    if e["T"] - cur["LastT"] <= gap:
                        cur["LastT"] = e["T"]
                    cur["EndTs"] = e["Ts"]
                    cur["Int"] = True
                    cur["IntTool"] = e.get("IT") == "tool"
                    close(cur)
                    cur = None
        if cur:
            close(cur)
        set_corrections(sess, rules)
        turns.extend(s["O"] for s in sess)

    turns.sort(key=lambda o: o["s"])
    meta = {"files": files_total, "sessions": len(sessions), "prompts": len(turns), "sources": per_source,
            "pricesChecked": prices["checked"], "pricesStatus": prices["status"], "unknownModels": pricer.unknown}
    return turns, meta


# ----------------------------------------------------------------------------------------------
# 4. Settings, anonymisation and sending (port of sync.ps1)
# ----------------------------------------------------------------------------------------------
class Agent:
    def __init__(self, quiet=False):
        self.work = data_dir()
        os.makedirs(self.work, exist_ok=True)
        self.quiet = quiet
        self.log_path = os.path.join(self.work, "sync.log")
        self.cfg_path = os.path.join(self.work, "config.json")

    def log(self, m):
        try:
            if os.path.exists(self.log_path) and os.path.getsize(self.log_path) > 256 * 1024:
                with open(self.log_path, "r", encoding="utf-8", errors="replace") as f:
                    tail = f.read().splitlines()[-500:]
                with open(self.log_path, "w", encoding="utf-8") as f:
                    f.write("\n".join(tail) + "\n")
            with open(self.log_path, "a", encoding="utf-8") as f:
                f.write("%s  %s\n" % (_dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), m))
        except OSError:
            pass
        if not self.quiet:
            print(m)

    def config(self):
        """Settings from config.json (written by --install); the address and the key always come from
        this file's embedded part when there is one, so a freshly downloaded webhook replaces an old key."""
        cfg = {"sources": ["claude-code"], "shareText": False, "shareProjects": False, "interval": "1h", "lang": "pl"}
        if isinstance(AGENT_CONFIG, dict):
            cfg.update(AGENT_CONFIG)
        saved = read_json(self.cfg_path, {})
        if isinstance(saved, dict):
            cfg.update(saved)
        if isinstance(AGENT_CONFIG, dict):
            for k in ("server", "apiKey"):
                if AGENT_CONFIG.get(k):
                    cfg[k] = AGENT_CONFIG[k]
        return cfg

    def files(self):
        """Counting rules: embedded by the site; next to this file in a repository checkout."""
        if isinstance(AGENT_FILES, dict):
            files = dict(AGENT_FILES)
        else:
            here = os.path.dirname(os.path.abspath(__file__))
            files = {}
            for n in ("reguly.json", "woda.json", "ceny.json"):
                for p in (os.path.join(here, n), os.path.join(here, "..", "..", "report", n)):
                    if os.path.exists(p):
                        with open(p, "r", encoding="utf-8-sig") as f:
                            files[n] = f.read()
                        break
        cp = os.path.join(self.work, "ceny.json")
        if "ceny.json" in files and not os.path.exists(cp):   # later kept up to date by the agent itself
            write_json(cp, None, files["ceny.json"])
        return files

    def sync(self, send_all=False, full=False):
        global LANG
        cfg = self.config()
        LANG = "en" if cfg.get("lang") == "en" else "pl"
        server = str(cfg.get("server") or "").rstrip("/")
        if server == "https://howmuchwaterdidaiused.sikorajakub.pl":   # the site moved
            server = "https://howmuchwaterdidaiused.com"
        if not server or not cfg.get("apiKey"):
            raise RuntimeError(t("no_key"))
        sources = active_sources(cfg)
        if not sources:
            self.log(t("no_source"))
            return 0
        share_text = cfg.get("shareText") is True
        share_projects = cfg.get("shareProjects") is True
        state_path = os.path.join(self.work, "stan.json")
        map_path = os.path.join(self.work, "projekty.json")
        state = read_json(state_path, {}) or {}
        sources_sig = ",".join(sorted(sources))
        sources_changed = "sources" in state and state.get("sources") != sources_sig
        sharing_changed = "shareText" in state and ((state.get("shareText") is True) != share_text
                                                    or (state.get("shareProjects") is True) != share_projects)
        source_sig = source_signature(sources)

        if (not send_all and not full and not sharing_changed and not sources_changed and state.get("lastSync")
                and state.get("agentVersion") == AGENT_VERSION and state.get("sourceSig") == source_sig):
            self.log(t("no_local_changes"))
            return 0

        found = detect_sources()
        for s in sources:
            if not found[s]:
                self.log(t("no_projects", SOURCE_NAMES[s], source_path(s)))

        turns, meta = compute(self.work, self.files(), full=full, log=lambda m: self.log("    " + m), sources=sources)
        if meta["unknownModels"]:
            self.log("    " + t("unknown_models", ", ".join(meta["unknownModels"])))
        if len(sources) > 1:
            self.log("    " + t("per_source", ", ".join("%s %d" % (SOURCE_NAMES[s], meta["sources"].get(s, 0)) for s in sources)))

        # the last sent prompt end per source, so one busy tool never hides the recent history of another
        prev_ends = {}
        if isinstance(state.get("lastEndBySource"), dict):
            for s, v in state["lastEndBySource"].items():
                try:
                    prev_ends[str(s)] = parse_ticks(str(v))
                except ValueError:
                    pass
        elif state.get("lastEnd"):
            try:   # state of the agent from before sources: it sent Claude Code only
                prev_ends["claude-code"] = parse_ticks(state["lastEnd"])
            except ValueError:
                pass
        has_last_end = bool(prev_ends)
        since = {}
        if not send_all and not sharing_changed and not sources_changed:
            for s in sources:
                if s in prev_ends:
                    since[s] = prev_ends[s] - 2 * TICKS_DAY   # prompts can still grow: resend 2 days
        projects = read_json(map_path, {}) or {}
        new_ends = dict(prev_ends)
        send = []
        for o in turns:
            src = o.get("src") or "claude-code"
            end = parse_ticks(o["e"])
            if src not in new_ends or end > new_ends[src]:
                new_ends[src] = end
            if src in since and end < since[src]:
                continue
            if not share_text:
                o.pop("x", None); o.pop("tw", None)
            if not share_projects:
                o["p"] = anon_project_name(str(o["p"]), projects)
            send.append(o)
        if not share_projects:
            write_json(map_path, projects)

        os_name = "macos" if IS_MAC else "linux"
        ua = "%s-agent/%s (%s)" % (APP, AGENT_VERSION, os_name)

        def save_state(payload_hash):
            state["lastSync"] = _dt.datetime.now().astimezone().isoformat()
            if new_ends:
                state["lastEndBySource"] = {s: ticks_to_iso(v) for s, v in sorted(new_ends.items())}
                state["lastEnd"] = ticks_to_iso(max(new_ends.values()))   # kept for older readers
            state["sources"] = sources_sig
            state["agentVersion"] = AGENT_VERSION
            state["shareText"] = share_text
            state["shareProjects"] = share_projects
            state["sourceSig"] = source_sig
            state["lastPayloadHash"] = payload_hash
            write_json(state_path, state)

        server_skipped_days = 0
        if send and (not has_last_end or send_all):
            server_days = None
            state_req = urllib.request.Request(server + "/api/ingest/state", method="GET", headers={
                "x-api-key": str(cfg["apiKey"]), "user-agent": ua})
            try:
                with urllib.request.urlopen(state_req, timeout=20) as r:
                    state_res = json.loads(r.read().decode("utf-8") or "{}")
                    if isinstance(state_res.get("days"), dict):
                        server_days = state_res["days"]
            except urllib.error.HTTPError as e:
                if e.code == 401:
                    raise RuntimeError(t("key_401"))
            except urllib.error.URLError:
                pass
            if server_days:
                local_days = compute_day_digests(send)
                filtered = []
                matched_days = set()
                for o in send:
                    day = utc_day_from_ms((parse_ticks(o["s"]) - TICKS_EPOCH) // 10000)
                    if day in server_days and local_days.get(day) == server_days[day]:
                        matched_days.add(day)
                        continue
                    filtered.append(o)
                server_skipped_days = len(matched_days)
                send = filtered

        payload_raw = json.dumps({"shareText": share_text, "shareProjects": share_projects, "sources": sources_sig, "turns": send},
                                 ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        payload_hash = hashlib.sha256(payload_raw.encode("utf-8")).hexdigest()
        if not send or (not send_all and not sharing_changed and not sources_changed and state.get("lastPayloadHash") == payload_hash):
            save_state(payload_hash)
            self.log(t("already_on_server", server_skipped_days) if server_skipped_days else t("no_new_turns"))
            return 0

        accepted = rejected = skipped = 0
        for i in range(0, len(send), 1000):
            body = json.dumps({"turns": send[i:i + 1000], "agent": {"version": AGENT_VERSION, "os": os_name,
                                                                     "source": sources[0], "sources": sources}},
                              ensure_ascii=False).encode("utf-8")
            req = urllib.request.Request(server + "/api/ingest", data=body, method="POST", headers={
                "x-api-key": str(cfg["apiKey"]), "content-type": "application/json; charset=utf-8",
                "user-agent": ua})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    res = json.loads(r.read().decode("utf-8") or "{}")
            except urllib.error.HTTPError as e:
                if e.code == 401:
                    raise RuntimeError(t("key_401"))
                raise RuntimeError(t("send_fail", server, "HTTP %d" % e.code))
            except urllib.error.URLError as e:
                hint = t("ssl_hint") if IS_MAC and "CERTIFICATE" in str(e.reason).upper() else ""
                raise RuntimeError(t("send_fail", server, e.reason) + hint)
            accepted += int(res.get("accepted", 0))
            rejected += int(res.get("rejectedCount", 0))
            skipped += int(res.get("skipped", 0))

        save_state(payload_hash)
        msg = t("sent", len(send), len(turns), accepted)
        if skipped:
            msg += t("skipped_unchanged", skipped)
        if rejected:
            msg += t("rejected", rejected)
        self.log(msg)
        if not self.quiet:
            print(t("report", server))
        return 0


# ----------------------------------------------------------------------------------------------
# 5. Install: questions in the terminal + sending in the background (launchd / systemd --user / cron)
# ----------------------------------------------------------------------------------------------
INTERVALS = {"30m": 1800, "1h": 3600, "6h": 21600, "1d": 86400}
LAUNCHD_LABEL = "com." + APP + ".agent"
CRON_MARK = "# " + APP


def L(pl, en):
    return en if LANG == "en" else pl


def ask(question, default):
    """Yes/no question; Enter = default."""
    hint = L(" [T/n] ", " [Y/n] ") if default else L(" [t/N] ", " [y/N] ")
    while True:
        try:
            a = input(question + hint).strip().lower()
        except EOFError:
            return default
        if not a:
            return default
        if a in ("t", "tak", "y", "yes"):
            return True
        if a in ("n", "nie", "no"):
            return False


def ask_interval(default):
    keys = list(INTERVALS)
    labels = {"30m": L("co 30 minut", "every 30 minutes"), "1h": L("co godzinę (zalecane)", "every hour (recommended)"),
              "6h": L("co 6 godzin", "every 6 hours"), "1d": L("raz dziennie (17:30)", "once a day (17:30)")}
    print(L("Jak często wysyłać dane?", "How often should data be sent?"))
    for i, k in enumerate(keys, 1):
        print("  %d) %s%s" % (i, labels[k], L("  <- teraz", "  <- now") if k == default else ""))
    while True:
        try:
            a = input(L("Wybierz 1-4 [Enter = %s]: ", "Choose 1-4 [Enter = %s]: ") % (keys.index(default) + 1)).strip()
        except EOFError:
            return default
        if not a:
            return default
        if a in ("1", "2", "3", "4"):
            return keys[int(a) - 1]


def run(cmd, check=True):
    return subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True, check=check)


def schedule_mac(script, interval):
    agents = os.path.expanduser("~/Library/LaunchAgents")
    os.makedirs(agents, exist_ok=True)
    plist = os.path.join(agents, LAUNCHD_LABEL + ".plist")
    if interval == "1d":
        when = "<key>StartCalendarInterval</key><dict><key>Hour</key><integer>17</integer><key>Minute</key><integer>30</integer></dict>"
    else:
        when = "<key>StartInterval</key><integer>%d</integer>" % INTERVALS[interval]
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    work = data_dir()
    with open(plist, "w", encoding="utf-8") as f:
        f.write("""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>%s</string>
  <key>ProgramArguments</key>
  <array><string>%s</string><string>%s</string><string>--quiet</string></array>
  %s
  <key>RunAtLoad</key><false/>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>%s</string>
  <key>StandardErrorPath</key><string>%s</string>
</dict>
</plist>
""" % (LAUNCHD_LABEL, esc(sys.executable), esc(script), when, esc(os.path.join(work, "launchd.log")), esc(os.path.join(work, "launchd.log"))))
    uid = os.getuid()
    run(["launchctl", "bootout", "gui/%d/%s" % (uid, LAUNCHD_LABEL)], check=False)
    r = run(["launchctl", "bootstrap", "gui/%d" % uid, plist], check=False)
    if r.returncode != 0:   # older macOS
        run(["launchctl", "unload", plist], check=False)
        run(["launchctl", "load", "-w", plist])
    return "launchd (~/Library/LaunchAgents/%s.plist)" % LAUNCHD_LABEL


def has_systemd_user():
    if not shutil.which("systemctl"):
        return False
    r = run(["systemctl", "--user", "show-environment"], check=False)
    return r.returncode == 0


def schedule_linux(script, interval):
    if has_systemd_user():
        d = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "systemd", "user")
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, APP + ".service"), "w", encoding="utf-8") as f:
            f.write("[Unit]\nDescription=howmuchwaterdidaiused webhook: send AI usage stats\nAfter=network-online.target\n\n"
                    "[Service]\nType=oneshot\nExecStart=%s %s --quiet\nNice=10\nIOSchedulingClass=idle\n" % (sys.executable, _sq(script)))
        when = "OnCalendar=*-*-* 17:30:00" if interval == "1d" else "OnBootSec=5min\nOnUnitActiveSec=%ds" % INTERVALS[interval]
        with open(os.path.join(d, APP + ".timer"), "w", encoding="utf-8") as f:
            f.write("[Unit]\nDescription=howmuchwaterdidaiused webhook timer\n\n[Timer]\n%s\nPersistent=true\n"
                    "RandomizedDelaySec=60\n\n[Install]\nWantedBy=timers.target\n" % when)
        run(["systemctl", "--user", "daemon-reload"])
        run(["systemctl", "--user", "enable", "--now", APP + ".timer"])
        return "systemd --user (%s.timer)" % APP
    if not shutil.which("crontab"):
        raise RuntimeError(L("Nie znalazłem ani systemd (dla użytkownika), ani crona. Uruchamiaj ręcznie: ",
                             "Found neither systemd (user) nor cron. Run it yourself: ") + "%s %s" % (sys.executable, script))
    spec = {"30m": "*/30 * * * *", "1h": "%d * * * *" % (os.getpid() % 60), "6h": "%d */6 * * *" % (os.getpid() % 60), "1d": "30 17 * * *"}[interval]
    line = "%s %s %s --quiet >/dev/null 2>&1 %s" % (spec, _sq(sys.executable), _sq(script), CRON_MARK)
    cur = run(["crontab", "-l"], check=False)
    lines = [l for l in (cur.stdout.splitlines() if cur.returncode == 0 else []) if CRON_MARK not in l]
    p = subprocess.run(["crontab", "-"], input="\n".join(lines + [line]) + "\n", universal_newlines=True)
    if p.returncode != 0:
        raise RuntimeError("crontab")
    return "cron"


def _sq(s):
    return "'" + s.replace("'", "'\\''") + "'" if re.search(r"[^\w@%+=:,./-]", s) else s


def unschedule():
    done = []
    if IS_MAC:
        plist = os.path.expanduser("~/Library/LaunchAgents/%s.plist" % LAUNCHD_LABEL)
        if os.path.exists(plist):
            run(["launchctl", "bootout", "gui/%d/%s" % (os.getuid(), LAUNCHD_LABEL)], check=False)
            run(["launchctl", "unload", plist], check=False)
            os.remove(plist)
            done.append("launchd")
        return done
    d = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "systemd", "user")
    if os.path.exists(os.path.join(d, APP + ".timer")):
        run(["systemctl", "--user", "disable", "--now", APP + ".timer"], check=False)
        for ext in (".timer", ".service"):
            try:
                os.remove(os.path.join(d, APP + ext))
            except OSError:
                pass
        run(["systemctl", "--user", "daemon-reload"], check=False)
        done.append("systemd")
    if shutil.which("crontab"):
        cur = run(["crontab", "-l"], check=False)
        if cur.returncode == 0 and CRON_MARK in cur.stdout:
            lines = [l for l in cur.stdout.splitlines() if CRON_MARK not in l]
            subprocess.run(["crontab", "-"], input="\n".join(lines) + "\n", universal_newlines=True)
            done.append("cron")
    return done


def install(agent, yes=False):
    global LANG
    cfg = agent.config()
    LANG = "en" if cfg.get("lang") == "en" else "pl"
    if not cfg.get("server") or not cfg.get("apiKey"):
        raise RuntimeError(t("no_key"))
    print("\n  howmuchwaterdidaiused  ·  %s\n" % L("instalacja webhooka", "webhook setup"))
    found = detect_sources()
    # first install: the tools found on this computer; later: what was chosen before
    if os.path.exists(agent.cfg_path):
        sources = active_sources(cfg)
    else:
        sources = [s for s in SOURCES if found[s]] or ["claude-code"]
    print(L("Źródła danych (narzędzia AI na tym komputerze):", "Data sources (AI tools on this computer):"))
    for s in SOURCES:
        print("  %-17s %-5s  %s" % (SOURCE_NAMES[s], L("jest", "found") if found[s] else L("brak", "none"), source_path(s)))
    print()
    interval = cfg.get("interval") if cfg.get("interval") in INTERVALS else "1h"
    share_text, share_projects = cfg.get("shareText") is True, cfg.get("shareProjects") is True
    if not yes:
        while True:
            chosen = [s for s in SOURCES if ask(L("Wysyłać dane z %s?", "Send data from %s?") % SOURCE_NAMES[s], s in sources)]
            if chosen:
                break
            print(L("Wybierz co najmniej jedno źródło.", "Choose at least one source."))
        sources = chosen
        print()
        interval = ask_interval(interval)
        print()
        print(L("Treść promptów (pierwsze 200 znaków). Bez niej strona nie pokaże raportów z promptów\n"
                "(najczęstsze słowa, sformułowania, podgląd treści); tokeny, czas, koszt i woda działają tak samo.",
                "Prompt text (first 200 characters). Without it the site shows no prompt reports\n"
                "(top words, phrases, text preview); tokens, time, cost and water work the same."))
        share_text = ask(L("Udostępniać treść promptów?", "Share prompt text?"), share_text)
        print()
        print(L("Nazwy projektów (nazwy folderów). Bez nich: \"projekt 1\", \"projekt 2\"...",
                "Project names (folder names). Without them: \"projekt 1\", \"projekt 2\"..."))
        share_projects = ask(L("Udostępniać nazwy projektów?", "Share project names?"), share_projects)
        print()

    target = os.path.join(agent.work, APP + ".py")
    me = os.path.abspath(__file__)
    if os.path.abspath(target) != me:
        shutil.copyfile(me, target)
    os.chmod(target, 0o700)
    saved = {"sources": sources or ["claude-code"], "interval": interval, "shareText": share_text, "shareProjects": share_projects, "lang": LANG}
    write_json(agent.cfg_path, saved)
    os.chmod(agent.cfg_path, 0o600)
    how = schedule_mac(target, interval) if IS_MAC else schedule_linux(target, interval)
    print(L("Źródła: %s", "Sources: %s") % ", ".join(SOURCE_NAMES[s] for s in saved["sources"]))
    print(L("Wysyłanie w tle: %s", "Background sending: %s") % how)
    if not IS_MAC and how.startswith("systemd"):
        linger = run(["loginctl", "show-user", os.environ.get("USER", ""), "-p", "Linger"], check=False).stdout.strip()
        if linger.endswith("=no"):
            print(L("  (działa, gdy jesteś zalogowany; żeby także bez logowania: sudo loginctl enable-linger $USER)",
                    "  (runs while you are logged in; to run without a login too: sudo loginctl enable-linger $USER)"))
    print(L("Webhook: %s", "Webhook: %s") % target)
    print()
    print(L("Pierwsze wysłanie danych...", "First send..."))
    agent.sync(send_all=True)
    print()
    print(L("Gotowe. Ustawienia zmienisz poleceniem:", "Done. Change the settings with:"))
    print("  %s %s --install" % (_sq(sys.executable), _sq(target)))
    return 0


def uninstall(agent, yes=False):
    global LANG
    LANG = "en" if agent.config().get("lang") == "en" else "pl"
    removed = unschedule()
    print(L("Wysyłanie w tle wyłączone", "Background sending stopped") + (" (%s)." % ", ".join(removed) if removed else "."))
    if yes or ask(L("Usunąć też folder webhooka (%s)?", "Also remove the webhook folder (%s)?") % agent.work, True):
        shutil.rmtree(agent.work, ignore_errors=True)
        print(L("Usunięto.", "Removed."))
    print(L("Dane wysłane wcześniej zostają na koncie; usuniesz je na stronie (Konto -> Usuń konto).",
            "Data sent earlier stays in your account; delete it on the site (Account -> Delete account)."))
    return 0


def status(agent):
    global LANG
    cfg = agent.config()
    LANG = "en" if cfg.get("lang") == "en" else "pl"
    print("howmuchwaterdidaiused %s  ·  %s %s" % (AGENT_VERSION, platform.system(), platform.release()))
    print(L("Strona: ", "Site: ") + str(cfg.get("server")))
    print(L("Folder: ", "Folder: ") + agent.work)
    print(L("Źródła: ", "Sources: ") + (", ".join(SOURCE_NAMES[s] for s in active_sources(cfg)) or "-"))
    print(L("Co ile: ", "Interval: ") + str(cfg.get("interval")))
    print(L("Treść promptów: ", "Prompt text: ") + (L("tak", "yes") if cfg.get("shareText") else L("nie", "no")))
    print(L("Nazwy projektów: ", "Project names: ") + (L("tak", "yes") if cfg.get("shareProjects") else L("nie", "no")))
    st = read_json(os.path.join(agent.work, "stan.json"), {}) or {}
    print(L("Ostatnie wysłanie: ", "Last send: ") + str(st.get("lastSync", "-")))
    if os.path.exists(agent.log_path):
        with open(agent.log_path, "r", encoding="utf-8", errors="replace") as f:
            tail = f.read().splitlines()[-5:]
        print(L("Dziennik:", "Log:"))
        for l in tail:
            print("  " + l)
    return 0


def main(argv=None):
    global LANG
    ap = argparse.ArgumentParser(prog=APP, description="howmuchwaterdidaiused webhook (macOS / Linux)")
    ap.add_argument("--install", action="store_true", help="set up sending in the background (asks a few questions)")
    ap.add_argument("--uninstall", action="store_true", help="stop sending in the background and remove the webhook")
    ap.add_argument("--status", action="store_true", help="show settings and the last log lines")
    ap.add_argument("--all", action="store_true", help="send the whole history, not only new prompts")
    ap.add_argument("--full", action="store_true", help="re-read all transcripts from the beginning")
    ap.add_argument("--quiet", action="store_true", help="no output (background runs); everything goes to sync.log")
    ap.add_argument("--yes", action="store_true", help="no questions, keep the current answers")
    ap.add_argument("--json", metavar="FILE", help=argparse.SUPPRESS)   # tests: write the computed turns, send nothing
    a = ap.parse_args(argv)
    if sys.version_info < (3, 8):
        print("Python 3.8+ is needed (python3 --version).")
        return 1
    agent = Agent(quiet=a.quiet)
    LANG = "en" if agent.config().get("lang") == "en" else "pl"
    try:
        if a.json:
            turns, meta = compute(agent.work, agent.files(), full=a.full, no_price_update=True, log=print,
                                  sources=active_sources(agent.config()))
            write_json(a.json, {"meta": meta, "turns": turns})
            return 0
        if a.install:
            return install(agent, yes=a.yes)
        if a.uninstall:
            return uninstall(agent, yes=a.yes)
        if a.status:
            return status(agent)
        return agent.sync(send_all=a.all, full=a.full)
    except KeyboardInterrupt:
        return 130
    except Exception as e:  # noqa: BLE001 - logged for the background runs
        agent.log(t("error", e))
        return 1


if __name__ == "__main__":
    sys.exit(main())
