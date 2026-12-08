// Water from Claude Code transcripts (~/.claude/projects/**/*.jsonl), read incrementally.
// A port of the water part of agent/unix/howmuchwaterdidaiused.py (to_event, read_transcript,
// water_of, the turn grouping in compute): the same rules give the same litres. When changing
// the counting there, change it here too (scripts/check-parity.mjs compares both).
//
// No VS Code API here, so the command line (src/cli.ts) can use it as well.
import { createReadStream, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/** litres per million tokens (report/woda.json, "litryNaMilionTokenow") */
export type Rates = { in: number; cw: number; cr: number; out: number };

/** A prompt (start of a turn) or an Esc (end of a turn) in a session; T = ms since the epoch. */
type Marker = { t: number; k: "p" | "i"; day?: string; cwd?: string };

export type State = {
  v: number;
  /** the rates the sums were counted with; other rates = count again */
  rates: string;
  /** bytes read from every transcript and its size at that time */
  files: Record<string, { off: number; len: number }>;
  /** per session, sorted by time */
  sessions: Record<string, Marker[]>;
  /** prompt uuids already seen (resumed sessions copy old lines into a new file) */
  uuids: Record<string, 1>;
  /** API message ids already counted -> day number; usage repeats on every line of one message */
  msgs: Record<string, number>;
  /** litres per local day of the prompt (YYYY-MM-DD) */
  days: Record<string, number>;
  /** litres per working directory of the prompt */
  cwds: Record<string, number>;
};

const STATE_VERSION = 1;
/** message ids older than this are forgotten (transcripts are deleted after 30 days by default) */
const KEEP_MSG_DAYS = 120;

export function emptyState(rates: Rates): State {
  return { v: STATE_VERSION, rates: JSON.stringify(rates), files: {}, sessions: {}, uuids: {}, msgs: {}, days: {}, cwds: {} };
}

/** A saved state, or a new one when it is from another version or other rates. */
export function reviveState(saved: unknown, rates: Rates): State {
  const s = saved as State | null;
  if (!s || s.v !== STATE_VERSION || s.rates !== JSON.stringify(rates)) return emptyState(rates);
  return s;
}

export function projectsDir() {
  const base = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  return path.join(base, "projects");
}

/** The local day, as the report and /bucket use it. */
export function localDay(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ----- 1. transcript line -> event (to_event) ---------------------------------------------------
type Usage = { in: number; cr: number; cw: number; out: number };
type Ev =
  | { k: "p" | "i"; t: number; sid: string; uuid: string; cwd: string }
  | { k: "a"; t: number; sid: string; mid: string; u: Usage };

const RX_TS = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

function blocks(content: unknown, kind: string): Record<string, unknown>[] {
  if (content == null || typeof content === "string") return [];
  const items = Array.isArray(content) ? content : typeof content === "object" ? [content] : [];
  return items.filter((b): b is Record<string, unknown> => !!b && typeof b === "object" && (b as { type?: unknown }).type === kind);
}

function textOf(content: unknown) {
  if (content == null) return "";
  if (typeof content === "string") return content;
  return blocks(content, "text").map(b => (b.text == null ? "" : String(b.text))).join("\n");
}

const int = (x: unknown) => {
  const n = Number(x);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

export function toEvent(line: string): Ev | null {
  const isA = line.includes('"type":"assistant"');
  if (!isA) {
    if (!line.includes('"type":"user"')) return null;
    // tool results do not start or end prompts - skipped without parsing (they are the bulk of the data)
    if (line.includes('"type":"tool_result"')) return null;
  }
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(line);
  } catch {
    return null;
  }
  if (!d || typeof d !== "object") return null;
  const type = d.type;
  if (type !== "user" && type !== "assistant") return null;
  // sidechain = subagent conversation: only its replies matter (their water belongs to your prompt)
  const side = d.isSidechain === true;
  if (side && type !== "assistant") return null;
  const uuid = d.uuid == null ? "" : String(d.uuid);
  const ts = d.timestamp == null ? "" : String(d.timestamp);
  const sid = d.sessionId == null ? "" : String(d.sessionId);
  if (!uuid || !ts || !sid) return null;
  const msg = d.message as Record<string, unknown> | undefined;
  if (!msg || typeof msg !== "object") return null;
  if (!RX_TS.test(ts.trim())) return null;
  // without an offset .NET (and the Python port) assume local time; Date.parse does the same for "T" forms
  const t = Date.parse(ts.trim().replace(" ", "T"));
  if (!Number.isFinite(t)) return null;

  if (type === "user") {
    const content = msg.content;
    if (blocks(content, "tool_result").length) return null;
    const text = textOf(content);
    const origin = d.origin as { kind?: unknown } | undefined;
    let kind: "p" | "i" | "other";
    if (text.startsWith("[Request interrupted")) kind = "i";
    else if (origin && typeof origin === "object") kind = origin.kind === "human" ? "p" : "other";
    else if (d.isMeta || d.isCompactSummary || text.startsWith("<local-command") || text.startsWith("<system-reminder") || text.startsWith("Caveat:")) kind = "other";
    else kind = "p";
    if (kind === "other") return null;
    return { k: kind, t, sid, uuid, cwd: d.cwd == null ? "" : String(d.cwd) };
  }

  const u = msg.usage as Record<string, unknown> | undefined;
  let tin = 0, cr = 0, cw = 0, out = 0;
  if (u && typeof u === "object") {
    out = int(u.output_tokens);
    tin = int(u.input_tokens);
    cr = int(u.cache_read_input_tokens);
    const cc = u.cache_creation as Record<string, unknown> | undefined;
    cw = cc && typeof cc === "object"
      ? int(cc.ephemeral_5m_input_tokens) + int(cc.ephemeral_1h_input_tokens)
      : int(u.cache_creation_input_tokens);
  }
  return { k: "a", t, sid, mid: msg.id == null ? "" : String(msg.id), u: { in: tin, cr, cw, out } };
}

// ----- 2. reading files (read_transcript) -------------------------------------------------------
async function listJsonl(dir: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(d: string) {
    let entries: import("node:fs").Dirent[];
    try {
      entries = await fs.readdir(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile() && e.name.endsWith(".jsonl")) out.push(p);
    }
  }
  await walk(dir);
  return out.sort();
}

/** Lines from byte `offset` up to the last complete line; returns the new offset.
 *  A line still being written (no trailing newline yet) is left for the next run. */
async function readFrom(file: string, offset: number, onLine: (line: string) => void): Promise<number> {
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    createReadStream(file, { start: offset })
      .on("data", c => chunks.push(c as Buffer))
      .on("end", () => resolve())
      .on("error", reject);
  });
  const buf = Buffer.concat(chunks);
  const lastNl = buf.lastIndexOf(0x0a);
  if (lastNl < 0) return offset;
  for (const raw of buf.subarray(0, lastNl + 1).toString("utf8").split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.length >= 2) onLine(line);
  }
  return offset + lastNl + 1;
}

// ----- 3. one scan: new lines of all files -> sums ----------------------------------------------
/** the marker in effect at time t (the last one not later than t) */
function markerAt(list: Marker[], t: number): Marker | null {
  let lo = 0, hi = list.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? null : list[found];
}

function insertSorted(list: Marker[], m: Marker) {
  let i = list.length;
  while (i > 0 && list[i - 1].t > m.t) i--;
  list.splice(i, 0, m);
}

export type ScanResult = { changedFiles: number; newLitres: number };

/**
 * Reads what was appended to the transcripts since the last scan and adds its water to `state`.
 * Prompts and Esc presses of all files go first, then replies: a subagent's replies live in
 * another file than the prompt they belong to.
 */
export async function scan(state: State, rates: Rates, dir = projectsDir()): Promise<ScanResult> {
  const files = await listJsonl(dir);
  const events: Ev[] = [];
  let changedFiles = 0;
  for (const f of files) {
    let size: number;
    try {
      size = (await fs.stat(f)).size;
    } catch {
      continue;
    }
    const prev = state.files[f];
    if (prev && prev.len === size) continue;
    // a file that shrank was rewritten: read it again from the start
    const start = prev && prev.off <= size ? prev.off : 0;
    try {
      const off = await readFrom(f, start, line => {
        const ev = toEvent(line);
        if (ev) events.push(ev);
      });
      state.files[f] = { off, len: size };
      changedFiles++;
    } catch {
      /* file removed or locked meanwhile: next scan */
    }
  }
  if (!events.length) return { changedFiles, newLitres: 0 };

  // prompts and interrupts: the turns the replies belong to
  for (const e of events) {
    if (e.k === "a") continue;
    if (e.k === "p") {
      if (state.uuids[e.uuid]) continue;
      state.uuids[e.uuid] = 1;
    }
    const list = (state.sessions[e.sid] ??= []);
    insertSorted(list, e.k === "p" ? { t: e.t, k: "p", day: localDay(e.t), cwd: e.cwd } : { t: e.t, k: "i" });
  }

  // replies (with subagents): water of each API message once, to the day of its prompt (water_of)
  const w = { in: rates.in / 1e6, cw: rates.cw / 1e6, cr: rates.cr / 1e6, out: rates.out / 1e6 };
  const today = Math.floor(Date.now() / 86_400_000);
  let newLitres = 0;
  for (const e of events) {
    if (e.k !== "a" || !e.mid || e.mid in state.msgs) continue;
    state.msgs[e.mid] = today;
    const m = markerAt(state.sessions[e.sid] ?? [], e.t);
    // before the first prompt of the session, or after an Esc: belongs to no prompt (as in compute())
    if (!m || m.k !== "p") continue;
    const l = e.u.in * w.in + e.u.cw * w.cw + e.u.cr * w.cr + e.u.out * w.out;
    if (!l) continue;
    state.days[m.day!] = (state.days[m.day!] ?? 0) + l;
    const cwd = m.cwd || "";
    state.cwds[cwd] = (state.cwds[cwd] ?? 0) + l;
    newLitres += l;
  }

  for (const [id, day] of Object.entries(state.msgs)) if (today - day > KEEP_MSG_DAYS) delete state.msgs[id];
  return { changedFiles, newLitres };
}

// ----- 4. sums --------------------------------------------------------------------------------------
export type Totals = { today: number; total: number; project: number | null; days: number };

/** today, the whole history and (when folders are given) the water of prompts run in those folders */
export function totals(state: State, folders: string[] = [], now = Date.now()): Totals {
  const todayKey = localDay(now);
  let total = 0;
  for (const v of Object.values(state.days)) total += v;
  let project: number | null = null;
  if (folders.length) {
    project = 0;
    const norm = (p: string) => path.resolve(p).replace(/[\\/]+$/, "");
    const roots = folders.map(norm);
    for (const [cwd, l] of Object.entries(state.cwds)) {
      if (!cwd) continue;
      const c = norm(cwd);
      if (roots.some(r => c === r || c.startsWith(r + path.sep))) project += l;
    }
  }
  return { today: state.days[todayKey] ?? 0, total, project, days: Object.keys(state.days).length };
}
