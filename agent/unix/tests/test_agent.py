# Tests of the Python agent on hand-made Claude Code transcripts; expected values worked out from build-report.ps1.
# Run: python3 agent/unix/tests/test_agent.py
import json, os, shutil, subprocess, sys, tempfile
AGENT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "howmuchwaterdidaiused.py")
ROOT = os.path.join(tempfile.gettempdir(), "hmw-agent-test")
shutil.rmtree(ROOT, ignore_errors=True)
HOME = ROOT + "/home"; PROJ = HOME + "/.claude/projects"
os.makedirs(PROJ + "/-home-u-projA/sessA/subagents", exist_ok=True)
os.makedirs(PROJ + "/-home-u-projB", exist_ok=True)
DATA = ROOT + "/data/howmuchwaterdidaiused"; os.makedirs(DATA, exist_ok=True)
# fixed prices so costs can be checked by hand
json.dump({"sprawdzono": "2999-01-01", "override": {}, "historia": {
    "claude-sonnet-4-5": [{"od": "2025-01-01", "in": 3, "out": 15, "cr": 0.3, "cw5": 3.75, "cw1": 6}],
    "claude-haiku-4-5": [{"od": "2025-01-01", "in": 1, "out": 5, "cr": 0.1, "cw5": 1.25, "cw1": 2}],
    "claude-opus-4-5": [{"od": "2025-01-01", "in": 5, "out": 25, "cr": 0.5, "cw5": 6.25, "cw1": 10},
                        {"od": "2026-11-26", "in": 50, "out": 250, "cr": 5, "cw5": 62.5, "cw1": 100}]}}, open(DATA + "/ceny.json", "w"))

n = [0]
def uid(): n[0] += 1; return "u%04d" % n[0]
def user(ts, text, sid="S1", cwd="/home/u/projA", **kw):
    d = {"type": "user", "uuid": uid(), "timestamp": ts, "sessionId": sid, "cwd": cwd, "message": {"role": "user", "content": text}}
    d.update(kw); return d
def asst(ts, mid, model, blocks, usage, sid="S1", **kw):
    d = {"type": "assistant", "uuid": uid(), "timestamp": ts, "sessionId": sid, "message": {"id": mid, "model": model, "content": blocks, "usage": usage}}
    d.update(kw); return d
T = lambda s: {"type": "text", "text": s}
TOOL = {"type": "tool_use", "name": "Bash", "input": {}}
D = "2026-11-25T"

A = [
  user(D+"10:00:00.000Z", "Napisz funkcję sortującą 😀 <ide_selection>kod z IDE</ide_selection>"),
  asst(D+"10:00:10.000Z", "m1", "claude-sonnet-4-5", [T("Robię")], {"input_tokens": 100, "cache_read_input_tokens": 1000, "output_tokens": 50, "cache_creation": {"ephemeral_5m_input_tokens": 200, "ephemeral_1h_input_tokens": 0}}),
  asst(D+"10:00:12.000Z", "m1", "claude-sonnet-4-5", [TOOL], {"input_tokens": 100, "cache_read_input_tokens": 1000, "output_tokens": 50, "cache_creation": {"ephemeral_5m_input_tokens": 200, "ephemeral_1h_input_tokens": 0}}),
  user(D+"10:00:20.000Z", [{"type": "tool_result", "content": "ok"}]),
  asst(D+"10:00:30.000Z", "m2", "claude-sonnet-4-5", [T("Gotowe. Coś jeszcze?")], {"input_tokens": 10, "output_tokens": 20}),
  user(D+"10:02:00.000Z", "<system-reminder>x</system-reminder>"),
  user(D+"10:02:30.000Z", "meta", isMeta=True),
  user(D+"10:05:00.000Z", "nadal nie działa, popraw to"),                                      # soft signal for turn 1
  asst(D+"10:05:20.000Z", "m3", "claude-sonnet-4-5", [T("Poprawiam")], {"input_tokens": 1, "output_tokens": 2}),
  asst(D+"10:40:20.000Z", "m4", "claude-sonnet-4-5", [T("Po przerwie")], {"input_tokens": 1, "output_tokens": 2}),   # 35 min gap
  user(D+"11:00:00.000Z", "<command-name>/model</command-name><command-args>opus</command-args>"),
  user(D+"11:01:00.000Z", "Zrób X"),
  asst(D+"11:01:05.000Z", "m5", "<synthetic>", [T("API Error: overloaded")], {"input_tokens": 0, "output_tokens": 0}, isApiErrorMessage=True),
  user(D+"11:10:00.000Z", "Dalej"),
  asst(D+"11:10:05.000Z", "m6", "claude-sonnet-4-5", [TOOL], {"input_tokens": 1, "output_tokens": 1}),
  user(D+"11:10:09.000Z", "[Request interrupted by user for tool use]"),
  user(D+"11:20:00.000Z", "Ostatni bez odpowiedzi"),
  user(D+"11:21:00.000Z", "x", origin={"kind": "task-notification"}),
]
SUB = [asst(D+"10:06:00.000Z", "s1", "claude-haiku-4-5", [T("sub")], {"input_tokens": 1000, "output_tokens": 100}, isSidechain=True)]
# session 2: resumed (copies of session 1 lines must not count twice), unknown and dated models, paste rule
B = [dict(A[0]), dict(A[1]),
  user(D+"12:00:00.000Z", "Sprawdź logi https://example.com/a i plik /etc/hosts `kod` proszę?", sid="S2", cwd="/home/u/projB/"),
  asst(D+"12:00:05.000Z", "b1", "claude-mystery-9", [T("hm")], {"input_tokens": 10, "output_tokens": 10}, sid="S2"),
  asst(D+"12:00:06.000Z", "b2", "claude-sonnet-4-5-20250929", [T("a")], {"input_tokens": 1000000, "output_tokens": 0}, sid="S2"),
  asst(D+"12:00:07.000Z", "b3", "claude-sonnet-4-5-20250929", [T("b")], {"input_tokens": 0, "output_tokens": 0}, sid="S2"),
  user(D+"12:01:00.000Z", '<pasted_content id="7">Traceback (most recent call last): Error</pasted_content> zobacz', sid="S2", cwd="/home/u/projB/"),
  asst(D+"12:01:05.000Z", "b4", "claude-opus-4-5", [T("x")], {"input_tokens": 1000000, "output_tokens": 0}, sid="S2"),
  asst("2026-11-26T12:00:00.000Z", "b5", "claude-opus-4-5", [T("next day price")], {"input_tokens": 1000000, "output_tokens": 0}, sid="S2"),
]
def write(path, rows, tail=""):
    with open(path, "w", encoding="utf-8") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in rows) + tail)
write(PROJ + "/-home-u-projA/sessA.jsonl", A)
write(PROJ + "/-home-u-projA/sessA/subagents/agent-1.jsonl", SUB)
partial = json.dumps(user(D+"13:00:00.000Z", "w trakcie zapisu", sid="S3"), separators=(",", ":"))
write(PROJ + "/-home-u-projB/sessB.jsonl", B, partial)            # last line not finished yet

env = dict(os.environ, HOME=HOME, XDG_DATA_HOME=ROOT + "/data", TZ="Europe/Warsaw")
def run():
    r = subprocess.run([sys.executable, AGENT, "--json", ROOT + "/out.json"], env=env, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    return json.load(open(ROOT + "/out.json"))
out = run(); turns = out["turns"]
by = {t["x"]: t for t in turns}
ok = fail = 0
def check(name, got, exp):
    global ok, fail
    good = got == exp if not isinstance(exp, float) else abs(got - exp) < 1e-9
    ok += good; fail += not good
    print(("PASS " if good else "FAIL ") + name + ("" if good else f"  got={got!r} expected={exp!r}"))

t1 = by["Napisz funkcję sortującą 😀"]
check("1 IDE context stripped, excerpt", t1["x"], "Napisz funkcję sortującą 😀")
check("1 length in UTF-16 units (emoji = 2)", t1["c"], 27)
check("1 words", t1["w"], 4)
check("1 output tokens once per message", t1["o"], 70)
check("1 replies counted per line", t1["r"], 3)
check("1 tools", t1["t"], 1)
check("1 active seconds", t1["a"], 30)
check("1 tokens in/cr/cw", (t1["in"], t1["cr"], t1["cw"]), (110, 1000, 200))
check("1 cost", t1["usd"], 0.0024)
check("1 water", t1["h2o"], 0.0152)
check("1 soft signal from next prompt", (t1["k"], t1.get("kr")), (1, "uporczywy problem"))
check("1 project from cwd", t1["p"], "projA")
check("1 model", t1["m"], "claude-sonnet-4-5")
check("1 words for prompt stats", t1["tw"], "napisz funkcję sortującą")
t2 = by["nadal nie działa, popraw to"]
check("2 idle gap splits segments", (t2["a"], t2.get("g")), (20, [[0, 20], [2120, 2120]]))
check("2 subagent cost and water", (t2.get("usds"), t2["usd"]), (0.0015, round(0.0015 + (1*3+2*15)/1e6*2, 4)))
check("2 subagent water added", t2["h2o"], round(1000*20e-6 + 100*100e-6 + 2*(1*20e-6 + 2*100e-6), 4))
t3 = by["/model opus"]
check("3 slash command", (t3.get("cmd"), "tw" in t3, t3["k"]), ("/model", False, 0))
t4 = by["Zrób X"]
check("4 API error", (t4["k"], t4.get("kr"), t4["m"]), (2, "błąd API", ""))
t5 = by["Dalej"]
check("5 stopped at a tool prompt", (t5["i"], t5["k"], t5.get("kr"), t5["a"]), (True, 2, "zatrzymane przy narzędziu", 9))
t6 = by["Ostatni bez odpowiedzi"]
check("6 last prompt, no next", (t6["k"], t6["nx"], t6["r"]), (0, False, 0))
check("system-reminder / meta / non-human prompts skipped", sum(1 for t in turns if t["sid"] == "S1"), 6)
s2 = [t for t in turns if t["sid"] == "S2"]
check("resumed session: copied lines not counted again", len(s2), 2)
b1 = s2[0]
check("B unknown model -> cu, dated id priced by alias", (b1.get("cu"), b1["usd"]), (True, 3.0))
check("B models by count", b1["m"], "claude-sonnet-4-5-20250929, claude-mystery-9")
check("B links, paths and code left out of words; question", (b1["tw"], b1.get("q")), ("sprawdź logi i plik proszę", True))
check("B project trailing slash", b1["p"], "projB")
check("B soft signal from a pasted traceback", (b1["k"], b1.get("kr")), (1, "zgłoszony błąd"))
b2 = s2[1]
check("B paste flag", b2.get("pst"), True)
check("B price changes by day (local date)", b2["usd"], 5.0 + 50.0)
check("unfinished last line not read yet", any(t["sid"] == "S3" for t in turns), False)
check("all prompts", len(turns), 8)

# incremental run: the line gets finished, a new reply arrives, an old transcript is deleted
with open(PROJ + "/-home-u-projB/sessB.jsonl", "a", encoding="utf-8") as f:
    f.write("\n" + json.dumps(asst(D+"13:00:09.000Z", "c1", "claude-sonnet-4-5", [T("ok")], {"input_tokens": 0, "output_tokens": 5}, sid="S3"), separators=(",", ":")) + "\n")
os.remove(PROJ + "/-home-u-projA/sessA/subagents/agent-1.jsonl")
turns = run()["turns"]
s3 = [t for t in turns if t["sid"] == "S3"]
check("incremental: finished line read on the next run", (len(s3), s3[0]["o"] if s3 else None, s3[0]["a"] if s3 else None), (1, 5, 9))
t2 = [t for t in turns if t["x"] == "nadal nie działa, popraw to"][0]
check("deleted transcript kept from the cache", t2.get("usds"), 0.0015)
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
