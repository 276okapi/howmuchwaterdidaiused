# End-to-end sync tests: local no-op skipping, reinstall reconciliation, and server deduplication.
# Run: python3 agent/unix/tests/test_sync.py
import http.server
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
AGENT = os.path.join(REPO, "agent", "unix", "howmuchwaterdidaiused.py")
spec = importlib.util.spec_from_file_location("hmw_agent", AGENT)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

ROOT = os.path.join(tempfile.gettempdir(), "hmw-sync-test")
shutil.rmtree(ROOT, ignore_errors=True)
HOME = os.path.join(ROOT, "home")
CLAUDE_DIR = os.path.join(HOME, ".claude")
PROJ = os.path.join(CLAUDE_DIR, "projects")
DATA = os.path.join(ROOT, "data", "howmuchwaterdidaiused")
os.makedirs(os.path.join(PROJ, "-home-u-projA"), exist_ok=True)
os.makedirs(DATA, exist_ok=True)

PRICES = {
    "sprawdzono": "2999-01-01",
    "override": {},
    "historia": {
        "claude-sonnet-4-5": [{"od": "2025-01-01", "in": 3, "out": 15, "cr": 0.3, "cw5": 3.75, "cw1": 6}],
    },
}
json.dump(PRICES, open(os.path.join(DATA, "ceny.json"), "w", encoding="utf-8"))

store = {}      # (sid, started_at ms) -> turn dict
requests_log = []


def store_key(t):
    s_ms = (mod.parse_ticks(t["s"]) - mod.TICKS_EPOCH) // 10000
    return (t["sid"], s_ms)


class MockIngestHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, obj):
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        requests_log.append(("GET", self.path, 0))
        if self.path == "/api/ingest/state":
            turns = list(store.values())
            days = mod.compute_day_digests(turns)
            return self._send(200, {"totalTurns": len(turns), "days": days})
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length).decode("utf-8"))
        turns = body.get("turns") or []
        requests_log.append(("POST", self.path, len(turns)))
        inserted = updated = skipped = 0
        for t in turns:
            key = store_key(t)
            prev = store.get(key)
            if prev is None:
                inserted += 1
                store[key] = t
            elif json.dumps(prev, sort_keys=True) != json.dumps(t, sort_keys=True):
                updated += 1
                store[key] = t
            else:
                skipped += 1
        return self._send(200, {
            "accepted": len(turns),
            "inserted": inserted,
            "updated": updated,
            "skipped": skipped,
            "rejectedCount": 0,
        })


def jline(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), MockIngestHandler)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

json.dump({
    "server": f"http://127.0.0.1:{port}",
    "apiKey": "cw_test_key_123456",
    "sources": ["claude-code"],
    "shareText": False,
    "shareProjects": False,
    "lang": "en",
}, open(os.path.join(DATA, "config.json"), "w", encoding="utf-8"))

transcript = os.path.join(PROJ, "-home-u-projA", "sess1.jsonl")
rows = [
    {"type": "user", "uuid": "u1", "timestamp": "2026-11-15T10:00:00.000Z", "sessionId": "S1",
     "cwd": "/home/u/projA", "message": {"role": "user", "content": "Hello"}},
    {"type": "assistant", "uuid": "a1", "timestamp": "2026-11-15T10:00:10.000Z", "sessionId": "S1",
     "message": {"id": "m1", "model": "claude-sonnet-4-5",
                 "content": [{"type": "text", "text": "Hi"}],
                 "usage": {"input_tokens": 100, "output_tokens": 50}}},
]
with open(transcript, "w", encoding="utf-8") as f:
    for r in rows:
        f.write(jline(r))

env = dict(os.environ, HOME=HOME, USERPROFILE=HOME, CLAUDE_CONFIG_DIR=CLAUDE_DIR, XDG_DATA_HOME=os.path.join(ROOT, "data"))


def run_py(*args):
    r = subprocess.run([sys.executable, AGENT, *args], env=env, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    return r


ok = fail = 0


def check(name, got, exp):
    global ok, fail
    good = got == exp
    ok += good
    fail += not good
    print(("PASS " if good else "FAIL ") + name + ("" if good else f"  got={got!r} expected={exp!r}"))


try:
    # 1. Initial sync uploads the single turn
    run_py()
    check("py 1 initial upload sends 1 turn", [r for r in requests_log if r[0] == "POST"], [("POST", "/api/ingest", 1)])
    check("py 1 stored deterministically with projekt- hash", next(iter(store.values()))["p"].startswith("projekt-"), True)

    # 2. Immediate re-run with no transcript changes skips locally (0 HTTP calls)
    requests_log.clear()
    run_py()
    check("py 2 unchanged local files -> 0 HTTP requests", requests_log, [])

    # 3. Touch transcript mtime without changing turns -> payload hash skips POST
    requests_log.clear()
    with open(transcript, "a", encoding="utf-8") as f:
        f.write("\n")
    run_py()
    check("py 3 mtime changed but payload identical -> 0 POSTs", [r for r in requests_log if r[0] == "POST"], [])

    # 4. Simulate uninstall + reinstall (wipe stan.json + projekty.json, run --all)
    requests_log.clear()
    for fname in ("stan.json", "projekty.json"):
        p = os.path.join(DATA, fname)
        if os.path.exists(p):
            os.remove(p)
    run_py("--all")
    check("py 4 reinstall queries /api/ingest/state", [r[1] for r in requests_log if r[0] == "GET"], ["/api/ingest/state"])
    check("py 4 reinstall with existing data -> 0 POSTs", [r for r in requests_log if r[0] == "POST"], [])
    check("py 4 store still has exactly 1 turn (no duplicates)", len(store), 1)

    # 5. Add a prompt on a new day -> sends only the new day
    requests_log.clear()
    with open(transcript, "a", encoding="utf-8") as f:
        f.write(jline({"type": "user", "uuid": "u2", "timestamp": "2026-11-21T09:00:00.000Z", "sessionId": "S1",
                       "cwd": "/home/u/projA", "message": {"role": "user", "content": "Next day"}}))
        f.write(jline({"type": "assistant", "uuid": "a2", "timestamp": "2026-11-21T09:00:05.000Z", "sessionId": "S1",
                       "message": {"id": "m2", "model": "claude-sonnet-4-5",
                                   "content": [{"type": "text", "text": "Ok"}],
                                   "usage": {"input_tokens": 20, "output_tokens": 10}}}))
    run_py("--all")
    check("py 5 new day after reinstall uploads only new turn", [r for r in requests_log if r[0] == "POST"], [("POST", "/api/ingest", 1)])
    check("py 5 total turns stored = 2", len(store), 2)

    # 6. Windows PowerShell sync.ps1 end-to-end parity against the same mock server
    if sys.platform == "win32":
        ps_dir = os.path.join(ROOT, "win-agent")
        os.makedirs(os.path.join(ps_dir, "sources"), exist_ok=True)
        for src in (
            os.path.join(REPO, "agent", "windows", "sync.ps1"),
            os.path.join(REPO, "report", "build-report.ps1"),
            os.path.join(REPO, "report", "reguly.json"),
            os.path.join(REPO, "report", "woda.json"),
        ):
            shutil.copy2(src, ps_dir)
        shutil.copy2(
            os.path.join(REPO, "agent", "windows", "sources", "source-claude-code.ps1"),
            os.path.join(ps_dir, "sources"),
        )
        json.dump(PRICES, open(os.path.join(ps_dir, "ceny.json"), "w", encoding="utf-8"))
        json.dump({
            "server": f"http://127.0.0.1:{port}",
            "apiKey": "cw_test_key_123456",
            "sources": ["claude-code"],
            "shareText": False,
            "shareProjects": False,
        }, open(os.path.join(ps_dir, "config.json"), "w", encoding="utf-8"))

        def run_ps(*args):
            cmd = ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", os.path.join(ps_dir, "sync.ps1"), "-Quiet", *args]
            r = subprocess.run(cmd, env=env, capture_output=True, text=True)
            assert r.returncode == 0, r.stdout + r.stderr
            return r

        # Reinstall on Windows with data already on server (populated by Python above): 0 POSTs!
        requests_log.clear()
        run_ps("-All")
        check("ps 6 fresh Windows reinstall queries state", [r[1] for r in requests_log if r[0] == "GET"], ["/api/ingest/state"])
        check("ps 6 Windows reinstall matches Python day digests -> 0 POSTs", [r for r in requests_log if r[0] == "POST"], [])

        # Repeat without changes -> 0 HTTP requests
        requests_log.clear()
        run_ps()
        check("ps 7 unchanged local files -> 0 HTTP requests", requests_log, [])

        # Add a 3rd day -> sends ONLY the 2-day window (2 turns; 2026-11-15 not re-sent, 2026-11-21 skipped on server)
        requests_log.clear()
        with open(transcript, "a", encoding="utf-8") as f:
            f.write(jline({"type": "user", "uuid": "u3", "timestamp": "2026-11-22T08:00:00.000Z", "sessionId": "S1",
                           "cwd": "/home/u/projA", "message": {"role": "user", "content": "Day three"}}))
            f.write(jline({"type": "assistant", "uuid": "a3", "timestamp": "2026-11-22T08:00:04.000Z", "sessionId": "S1",
                           "message": {"id": "m3", "model": "claude-sonnet-4-5",
                                       "content": [{"type": "text", "text": "Done"}],
                                       "usage": {"input_tokens": 10, "output_tokens": 5}}}))
        run_ps()
        check("ps 8 appends 3rd day -> skips >2d history and uploads 2-day window", [r for r in requests_log if r[0] == "POST"], [("POST", "/api/ingest", 2)])
        check("ps 8 total turns stored = 3", len(store), 3)
finally:
    srv.shutdown()

print(f"\n{ok} passed, {fail} failed")
sys.exit(1 if fail else 0)
