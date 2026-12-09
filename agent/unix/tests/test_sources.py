# Tests of the source adapters (Codex, Antigravity, Cursor) and of sending several sources at once,
# on hand-made logs; the adapters are ports of agent/windows/sources/source-*.ps1.
# Run: python3 agent/unix/tests/test_sources.py
import http.server, json, os, shutil, sqlite3, subprocess, sys, tempfile, threading
import datetime as dt

AGENT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "howmuchwaterdidaiused.py")
ROOT = os.path.join(tempfile.gettempdir(), "hmw-sources-test")
shutil.rmtree(ROOT, ignore_errors=True)
HOME = ROOT + "/home"
DATA = ROOT + "/data/howmuchwaterdidaiused"
os.makedirs(DATA)
json.dump({"sprawdzono": "2999-01-01", "override": {}, "historia": {
    "claude-sonnet-4-5": [{"od": "2025-01-01", "in": 3, "out": 15, "cr": 0.3, "cw5": 3.75, "cw1": 6}],
    "gpt-5-codex": [{"od": "2025-01-01", "in": 1.25, "out": 10, "cr": 0.125, "cw5": 1.25, "cw1": 1.25}],
    "gemini-3.1-pro-preview": [{"od": "2025-01-01", "in": 2, "out": 12, "cr": 0.2, "cw5": 2, "cw1": 2}]}},
    open(DATA + "/ceny.json", "w"))


def jl(path, rows, mode="w"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, mode, encoding="utf-8") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in rows))


def ms(iso):
    return int(dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


D = "2026-11-25T"
# --- Claude Code: one prompt; its message id "m1" is also a Cursor usage id (sources must not collide) ---
jl(HOME + "/.claude/projects/-home-u-cc/s.jsonl", [
    {"type": "user", "uuid": "c1", "timestamp": D + "09:00:00.000Z", "sessionId": "CC1", "cwd": "/home/u/cc",
     "message": {"role": "user", "content": "Claude prompt"}},
    {"type": "assistant", "uuid": "c2", "timestamp": D + "09:00:05.000Z", "sessionId": "CC1",
     "message": {"id": "m1", "model": "claude-sonnet-4-5", "content": [{"type": "text", "text": "ok"}],
                 "usage": {"input_tokens": 10, "output_tokens": 10}}},
])

# --- Codex: a current session (session id with ':' -> '_') and an old one without session_meta ---
CODEX1 = HOME + "/.codex/sessions/2026/11/25/rollout-2026-11-25T10-00-00-019a.jsonl"
tok = lambda ts, last, total=None: {"timestamp": ts, "type": "event_msg", "payload": {"type": "token_count", "info": dict(
    {"last_token_usage": last}, **({"total_token_usage": total} if total else {}))}}
jl(CODEX1, [
    {"timestamp": D + "10:00:00.000Z", "type": "session_meta", "payload": {"session_id": "019a-codex:1", "cwd": "/home/u/codexproj"}},
    {"timestamp": D + "10:00:00.000Z", "type": "turn_context", "payload": {"model": "gpt-5-codex", "cwd": "/home/u/codexproj"}},
    {"timestamp": D + "10:00:01.000Z", "type": "event_msg", "payload": {"type": "task_started"}},
    {"timestamp": D + "10:00:01.000Z", "type": "response_item", "payload": {"type": "message", "role": "user",
     "content": [{"type": "input_text", "text": "<environment_context>cwd</environment_context>"}]}},
    {"timestamp": D + "10:00:02.000Z", "type": "event_msg", "payload": {"type": "user_message", "message": "Napraw test"}},
    {"timestamp": D + "10:00:02.000Z", "type": "response_item", "payload": {"type": "message", "role": "user",
     "content": [{"type": "input_text", "text": "Napraw test"}]}},
    {"timestamp": D + "10:00:05.000Z", "type": "response_item", "payload": {"type": "function_call", "name": "shell"}},
    tok(D + "10:00:06.000Z", {"input_tokens": 1000, "cached_input_tokens": 400, "output_tokens": 100},
        {"input_tokens": 1000, "cached_input_tokens": 400, "output_tokens": 100}),
    tok(D + "10:00:07.000Z", {"input_tokens": 1000, "cached_input_tokens": 400, "output_tokens": 100},
        {"input_tokens": 1000, "cached_input_tokens": 400, "output_tokens": 100}),   # repeated totals: once
    tok(D + "10:00:10.000Z", {"input_tokens": 500, "cached_input_tokens": 0, "output_tokens": 50},
        {"input_tokens": 1500, "cached_input_tokens": 400, "output_tokens": 150}),
    {"timestamp": D + "10:01:00.000Z", "type": "event_msg", "payload": {"type": "task_started"}},
    {"timestamp": D + "10:01:01.000Z", "type": "event_msg", "payload": {"type": "user_message", "message": "Drugi"}},
    tok(D + "10:01:05.000Z", {"input_tokens": 100, "cached_input_tokens": 0, "output_tokens": 10}),
    {"timestamp": D + "10:01:09.000Z", "type": "event_msg", "payload": {"type": "turn_aborted"}},
])
jl(HOME + "/.codex/sessions/2026/11/25/rollout-2026-11-25T12-00-00-legacyid.jsonl", [
    {"timestamp": D + "12:00:00.000Z", "type": "response_item", "payload": {"type": "message", "role": "user",
     "content": [{"type": "input_text", "text": "Stary format"}]}},
    tok(D + "12:00:04.000Z", {"input_tokens": 10, "output_tokens": 5}),
])
ZST = bool(shutil.which("zstd")) or sys.version_info >= (3, 14)
if ZST:   # an archived session (.jsonl.zst)
    arch = HOME + "/.codex/sessions/2026/11/20/rollout-2026-11-20T08-00-00-archived.jsonl"
    jl(arch, [
        {"timestamp": "2026-11-20T08:00:00.000Z", "type": "event_msg", "payload": {"type": "user_message", "message": "Z archiwum"}},
        tok("2026-11-20T08:00:03.000Z", {"input_tokens": 20, "output_tokens": 2}),
    ])
    if shutil.which("zstd"):
        subprocess.run(["zstd", "-q", "--rm", arch], check=True)
    else:
        from compression import zstd
        open(arch + ".zst", "wb").write(zstd.compress(open(arch, "rb").read())); os.remove(arch)

# --- Antigravity: transcripts + the optional SQLite with workspace folders ---
AGY = HOME + "/.gemini/antigravity"
jl(AGY + "/brain/conv-aaaa1111/.system_generated/logs/transcript.jsonl", [
    {"type": "USER_INPUT", "source": "USER_EXPLICIT", "created_at": D + "14:00:00Z", "step_index": 0,
     "content": "Zbuduj stronę", "media": [{"mime": "image/png"}]},
    {"type": "PLANNER_RESPONSE", "source": "MODEL", "created_at": D + "14:00:20Z", "step_index": 1, "model": "gemini-4-hydrogen-high",
     "input_tokens": 2000, "cache_read_tokens": 1000, "output_tokens": 300, "tool_calls": [{}, {}]},
    {"type": "PLANNER_RESPONSE", "source": "MODEL", "created_at": D + "14:00:30Z", "step_index": 2, "model": "gemini-4-hydrogen-high",
     "status": "ERROR"},
    {"type": "SOMETHING_ELSE", "created_at": D + "14:00:31Z", "step_index": 3},
])
jl(AGY + "/brain/conv-bbbb2222/.system_generated/logs/transcript.jsonl", [
    {"type": "USER_INPUT", "created_at": D + "15:00:00Z", "step_index": 0, "content": "Lokalny model"},
    {"type": "PLANNER_RESPONSE", "created_at": D + "15:00:04Z", "step_index": 1, "model": "qwen3:8b",
     "input_tokens": 500, "output_tokens": 50},
])
con = sqlite3.connect(AGY + "/conversation_summaries.db")
con.execute("CREATE TABLE conversation_summaries (conversation_id TEXT, workspace_uris TEXT)")
con.execute("INSERT INTO conversation_summaries VALUES (?, ?)", ("conv-aaaa1111", json.dumps(["file:///home/u/agy%20proj"])))
con.commit(); con.close()

# --- Cursor: state.vscdb (cursorDiskKV) ---
CUR = HOME + "/.config/Cursor/User/globalStorage"
os.makedirs(CUR)
con = sqlite3.connect(CUR + "/state.vscdb")
con.execute("CREATE TABLE cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)")
for k, v in [
    ("composerData:comp1", {"createdAt": ms(D + "16:00:00Z"), "name": "UI"}),
    ("bubbleId:comp1:b1", {"type": 1, "text": "Dodaj przycisk", "createdAt": D + "16:00:00.000Z"}),
    ("bubbleId:comp1:b2", {"type": 2, "usageUuid": "m1", "tokenCount": {"inputTokens": 3000, "outputTokens": 200},
                           "modelInfo": {"modelName": "claude-sonnet-4-5"},
                           "timingInfo": {"clientRpcSendTime": ms(D + "16:00:01Z"), "clientEndTime": ms(D + "16:00:12Z")}}),
    ("bubbleId:comp1:b3", {"type": 2, "tokenCount": {"inputTokens": 0, "outputTokens": 0}}),   # time from the conversation start
    ("bubbleId:comp1:b4", {"type": 30}),
    ("otherKey", {"type": 1}),
]:
    con.execute("INSERT INTO cursorDiskKV VALUES (?, ?)", (k, json.dumps(v)))
con.commit(); con.close()

env = {k: v for k, v in os.environ.items() if k not in ("CLAUDE_CONFIG_DIR", "CODEX_HOME", "XDG_CONFIG_HOME")}
env.update(HOME=HOME, XDG_DATA_HOME=ROOT + "/data", TZ="Europe/Warsaw")
ALL = ["claude-code", "codex", "antigravity", "cursor"]


def config(**kw):
    c = {"server": "http://127.0.0.1:1", "apiKey": "cw_test", "sources": ALL, "shareText": True, "shareProjects": True, "lang": "en"}
    c.update(kw)
    json.dump(c, open(DATA + "/config.json", "w"))


def run(*args):
    r = subprocess.run([sys.executable, AGENT, *args], env=env, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    return r


def compute():
    run("--json", ROOT + "/out.json")
    return json.load(open(ROOT + "/out.json"))


ok = fail = 0


def check(name, got, exp):
    global ok, fail
    good = got == exp
    ok += good; fail += not good
    print(("PASS " if good else "FAIL ") + name + ("" if good else f"  got={got!r} expected={exp!r}"))


config()
out = compute(); turns = out["turns"]
by = {t["x"]: t for t in turns}
check("every turn tagged with its source", sorted({t["src"] for t in turns}), sorted(ALL))
check("meta: prompts per source", out["meta"]["sources"], {"claude-code": 1, "codex": 3 + ZST, "antigravity": 2, "cursor": 1})

c1 = by["Napraw test"]
check("codex: session id from session_meta, normalised", c1["sid"], "019a-codex_1")
check("codex: project from cwd", c1["p"], "codexproj")
check("codex: input without cached, cached, output; repeated totals counted once", (c1["in"], c1["cr"], c1["o"]), (1100, 400, 150))
check("codex: replies and tool calls", (c1["r"], c1["t"]), (3, 1))
check("codex: active seconds", c1["a"], 8)
check("codex: cost", c1["usd"], round((1100 * 1.25 + 400 * 0.125 + 150 * 10) / 1e6, 4))
check("codex: model", c1["m"], "gpt-5-codex")
check("codex: context-only and duplicate user messages are not prompts", sum(1 for t in turns if t["sid"] == "019a-codex_1"), 2)
c2 = by["Drugi"]
check("codex: turn_aborted = interrupt", (c2["i"], c2["k"], c2.get("kr"), c2["a"]), (True, 2, "przerwanie (Esc)", 8))
c3 = by["Stary format"]
check("codex: old file: session id from the file name, model fallback unpriced", (c3["sid"], c3["m"], c3.get("cu")), ("legacyid", "codex", True))
if ZST:
    check("codex: .jsonl.zst archive read", by.get("Z archiwum", {}).get("sid"), "archived")

a1 = by["Zbuduj stronę"]
check("antigravity: project from conversation_summaries.db", a1["p"], "agy proj")
check("antigravity: tokens, tools, images", (a1["in"], a1["cr"], a1["o"], a1["t"], a1["img"], a1["r"]), (2000, 1000, 300, 2, 1, 2))
check("antigravity: gemini-4-hydrogen priced by alias", a1["usd"], round((2000 * 2 + 1000 * 0.2 + 300 * 12) / 1e6, 4))
check("antigravity: error reply", (a1["k"], a1.get("kr")), (2, "błąd API"))
a2 = by["Lokalny model"]
check("antigravity: no database entry -> conversation id as project", a2["p"], "antigravity-conv-bbb")
check("local model costs nothing and is not unknown", (a2["usd"], a2.get("cu")), (0.0, None))

u1 = by["Dodaj przycisk"]
check("cursor: same message id as Claude Code still counted", (u1["in"], u1["o"]), (3000, 200))
check("claude: its own message m1 counted too", by["Claude prompt"]["o"], 10)
check("cursor: time from timingInfo, a reply without one from the conversation start", (u1["a"], u1["r"]), (12, 2))
check("cursor: models (a reply without a model is 'cursor')", sorted(u1["m"].split(", ")), ["claude-sonnet-4-5", "cursor"])
check("cursor: project, cost", (u1["p"], u1["usd"]), ("cursor", round((3000 * 3 + 200 * 15) / 1e6, 4)))

# incremental: Codex keeps the session id of an earlier read when the file grows
jl(CODEX1, [
    {"timestamp": D + "10:30:00.000Z", "type": "event_msg", "payload": {"type": "task_started"}},
    {"timestamp": D + "10:30:01.000Z", "type": "event_msg", "payload": {"type": "user_message", "message": "Trzeci"}},
    tok(D + "10:30:04.000Z", {"input_tokens": 50, "cached_input_tokens": 0, "output_tokens": 5}),
], mode="a")
turns = compute()["turns"]
t3 = [t for t in turns if t.get("x") == "Trzeci"]
check("codex incremental: appended prompt keeps the session id", [t["sid"] for t in t3], ["019a-codex_1"])
check("codex incremental: earlier prompts kept", len([t for t in turns if t["src"] == "codex"]), 4 + ZST)

# only the chosen sources are read
config(sources=["cursor", "nonsense"])
check("only switched-on sources", sorted({t["src"] for t in compute()["turns"]}), ["cursor"])

# --- sending: several sources in one request, a watermark per source ---
posts = []


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        posts.append(("GET", None))
        raw = json.dumps({"days": {}}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])).decode())
        posts.append(("POST", body))
        raw = json.dumps({"accepted": len(body["turns"]), "rejectedCount": 0, "skipped": 0}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
server = "http://127.0.0.1:%d" % srv.server_address[1]
try:
    # the state of the agent from before sources (Claude Code only), already sent up to a late date
    json.dump({"lastSync": "2026-12-01T00:00:00+01:00", "lastEnd": "2026-12-30T00:00:00+00:00", "agentVersion": "1.0.0",
               "shareText": True, "shareProjects": True}, open(DATA + "/stan.json", "w"))
    config(server=server)
    run("--quiet")
    sent = [p[1] for p in posts if p[0] == "POST"]
    srcs = sorted({t["src"] for b in sent for t in b["turns"]})
    check("upgrade: new sources send their whole history, Claude Code only after its watermark", srcs, ["antigravity", "codex", "cursor"])
    check("agent meta lists the sources", sent[0]["agent"]["sources"] if sent else None, ALL)
    st = json.load(open(DATA + "/stan.json"))
    check("state: watermark per source", sorted(st.get("lastEndBySource", {})), sorted(ALL))
    check("state: sources", st.get("sources"), ",".join(sorted(ALL)))

    posts.clear()
    run("--quiet")
    check("no local changes -> no requests", posts, [])

    posts.clear()
    config(server=server, sources=["claude-code", "codex"])
    run("--quiet")
    sent = [p[1] for p in posts if p[0] == "POST"]
    check("sources changed -> resend the chosen ones in full", sorted({t["src"] for b in sent for t in b["turns"]}), ["claude-code", "codex"])
finally:
    srv.shutdown()

r = run("--status")
check("--status shows the sources", "Sources: Claude Code, OpenAI Codex CLI" in r.stdout, True)
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
