// Everything the app does with the Python agent, without Electron (so it can be tested with node --test).
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");

const APP = "howmuchwaterdidaiused";
const AGENT = "howmuchwaterdidaiused.py";
const RULE_FILES = ["reguly.json", "woda.json", "ceny.json"];
const INTERVALS = ["30m", "1h", "6h", "1d"];
/** Data sources the Python agent reads (the same ids as on Windows and on the site). */
const SOURCES = [
  { id: "claude-code", name: "Claude Code" },
  { id: "codex", name: "OpenAI Codex CLI" },
  { id: "antigravity", name: "Antigravity" },
  { id: "cursor", name: "Cursor" },
];
const SOURCE_IDS = SOURCES.map(s => s.id);

/** The agent's folder: the same place the Python agent uses. */
function dataDir(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === "darwin") return path.join(home, "Library", "Application Support", APP);
  return path.join(env.XDG_DATA_HOME || path.join(home, ".local", "share"), APP);
}

/** Where each source keeps its logs: the same paths as the Python agent's source_path(). */
function sourcePaths(platform = process.platform, env = process.env, home = os.homedir()) {
  const cursorBase = platform === "darwin"
    ? path.join(home, "Library", "Application Support", "Cursor")
    : path.join(env.XDG_CONFIG_HOME || path.join(home, ".config"), "Cursor");
  return {
    "claude-code": path.join(env.CLAUDE_CONFIG_DIR || path.join(home, ".claude"), "projects"),
    codex: path.join(env.CODEX_HOME || path.join(home, ".codex"), "sessions"),
    antigravity: path.join(home, ".gemini", "antigravity", "brain"),
    cursor: path.join(cursorBase, "User", "globalStorage", "state.vscdb"),
  };
}

/** {source id: true when its logs are on this computer} */
function detectSources(paths = sourcePaths()) {
  return Object.fromEntries(SOURCE_IDS.map(id => [id, fs.existsSync(paths[id])]));
}

/** Known source ids only, each once, in the usual order; null when none. */
function cleanSources(list) {
  const ids = SOURCE_IDS.filter(id => Array.isArray(list) && list.includes(id));
  return ids.length ? ids : null;
}

function readJson(p, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8").replace(/^﻿/, ""));
  } catch {
    return fallback;
  }
}

/** Environment for python: without what an AppImage or Electron sets for itself. */
function cleanEnv(env = process.env) {
  const e = { ...env };
  for (const k of ["LD_LIBRARY_PATH", "LD_PRELOAD", "PYTHONHOME", "PYTHONPATH", "ELECTRON_RUN_AS_NODE", "APPDIR", "APPIMAGE", "ARGV0", "OWD"]) delete e[k];
  // an app started from Finder / a desktop menu has a short PATH
  const extra = ["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"];
  e.PATH = [...new Set([...(e.PATH || "").split(":").filter(Boolean), ...extra])].join(":");
  return e;
}

function pythonVersion(bin, env) {
  return new Promise(resolve => {
    execFile(bin, ["-c", "import sys; print('%d.%d.%d' % sys.version_info[:3])"], { env, timeout: 20000 }, (err, out) => {
      if (err) return resolve(null);
      const v = String(out).trim();
      return resolve(/^\d+\.\d+\.\d+$/.test(v) ? v : null);
    });
  });
}

const atLeast38 = v => {
  const [a, b] = v.split(".").map(Number);
  return a > 3 || (a === 3 && b >= 8);
};

/**
 * python3 (3.8 or newer). On macOS /usr/bin/python3 is a stub until the Command Line Tools are
 * installed; running it then fails, so it is simply not found and the app offers to install them.
 */
async function findPython(platform = process.platform, override = null) {
  const env = cleanEnv();
  // HOWMUCHWATER_PYTHON: a chosen python3 (an unusual install, or tests)
  const candidates = override ? [override] : platform === "darwin"
    ? ["/opt/homebrew/bin/python3", "/usr/local/bin/python3", "/usr/bin/python3", "python3"]
    : ["/usr/bin/python3", "/usr/local/bin/python3", "python3"];
  for (const bin of candidates) {
    if (bin.startsWith("/") && !fs.existsSync(bin)) continue;
    const v = await pythonVersion(bin, env);
    if (v && atLeast38(v)) return { bin, version: v };
  }
  return null;
}

/** The agent with the address, key, options and counting rules written in (same as the site's buildPythonAgent). */
function buildAgent(src, config, files) {
  const literal = v => `json.loads(${JSON.stringify(JSON.stringify(v))})`;
  const cfgLine = /^AGENT_CONFIG = None\b.*$/m;
  const filesLine = /^AGENT_FILES = None\b.*$/m;
  if (!cfgLine.test(src) || !filesLine.test(src)) throw new Error(`${AGENT}: AGENT_CONFIG / AGENT_FILES lines not found`);
  return src.replace(cfgLine, () => `AGENT_CONFIG = ${literal(config)}`).replace(filesLine, () => `AGENT_FILES = ${literal(files)}`);
}

/** Newest agent files from the site; the bundled copies when the site can't be reached. */
async function agentSources(server, bundledDir, fetchImpl = fetch) {
  const names = [AGENT, ...RULE_FILES];
  const out = {};
  let fromSite = true;
  for (const n of names) {
    let text = null;
    try {
      const r = await fetchImpl(`${server}/api/agent/file/${n}?download=1`, { signal: AbortSignal.timeout(15000) });
      if (r.ok) text = (await r.text()).replace(/^﻿/, "");
    } catch {
      /* offline: bundled copy */
    }
    if (n === AGENT && text && !/^AGENT_CONFIG = None\b/m.test(text)) text = null; // not the agent (an error page)
    if (text == null) {
      fromSite = false;
      text = fs.readFileSync(path.join(bundledDir, n), "utf8").replace(/^﻿/, "");
    }
    out[n] = text;
  }
  return { src: out[AGENT], files: Object.fromEntries(RULE_FILES.map(n => [n, out[n]])), fromSite };
}

/** What is installed on this computer now. */
function status(dir = dataDir(), paths = sourcePaths()) {
  const cfg = readJson(path.join(dir, "config.json"));
  const st = readJson(path.join(dir, "stan.json"), {}) || {};
  let lastLog = "";
  try {
    const lines = fs.readFileSync(path.join(dir, "sync.log"), "utf8").trim().split(/\r?\n/);
    lastLog = lines[lines.length - 1] || "";
  } catch {
    /* no log yet */
  }
  const detected = detectSources(paths);
  return {
    installed: !!cfg && fs.existsSync(path.join(dir, AGENT)),
    options: {
      // first install: the tools found on this computer; later: what was chosen before
      sources: cleanSources(cfg?.sources) || cleanSources(SOURCE_IDS.filter(id => detected[id])) || ["claude-code"],
      interval: INTERVALS.includes(cfg?.interval) ? cfg.interval : "1h",
      shareText: cfg?.shareText === true,
      shareProjects: cfg?.shareProjects === true,
    },
    lastSync: st.lastSync || null,
    lastLog,
    detected,
    hasClaudeData: detected["claude-code"],
    dir,
  };
}

/** Runs python with the given arguments; every output line goes to onLine. Resolves with the exit code and the last lines. */
function runPython(bin, args, onLine = () => {}) {
  return new Promise(resolve => {
    const p = spawn(bin, ["-u", ...args], { env: { ...cleanEnv(), PYTHONIOENCODING: "utf-8" }, stdio: ["ignore", "pipe", "pipe"] });
    const tail = [];
    let buf = "";
    const take = chunk => {
      buf += chunk.toString("utf8");
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) {
        if (!l.trim()) continue;
        tail.push(l);
        if (tail.length > 40) tail.shift();
        onLine(l);
      }
    };
    p.stdout.on("data", take);
    p.stderr.on("data", take);
    p.on("error", e => resolve({ code: -1, tail: [String(e.message || e)] }));
    p.on("close", code => {
      if (buf.trim()) tail.push(buf);
      resolve({ code: code ?? -1, tail });
    });
  });
}

/**
 * Installs (or re-installs with new options): writes config.json with the chosen options, then runs
 * the agent's own --install --yes, which copies it to the agent folder, schedules it and sends the first data.
 */
async function install({ python, server, apiKey, lang, options, bundledDir, workDir, onLine, fetchImpl }) {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const { src, files, fromSite } = await agentSources(server, bundledDir, fetchImpl);
  const opts = {
    sources: cleanSources(options.sources) || ["claude-code"],
    interval: INTERVALS.includes(options.interval) ? options.interval : "1h",
    shareText: options.shareText === true,
    shareProjects: options.shareProjects === true,
  };
  const config = { server, apiKey, lang: lang === "en" ? "en" : "pl", ...opts };
  // the agent keeps its saved answers over the embedded ones, so the chosen options go there first
  const cfgPath = path.join(dir, "config.json");
  const saved = { ...(readJson(cfgPath, {}) || {}), ...opts, lang: config.lang };
  fs.writeFileSync(cfgPath, JSON.stringify(saved, null, 2), { mode: 0o600 });
  fs.mkdirSync(workDir, { recursive: true });
  const tmp = path.join(workDir, AGENT);
  fs.writeFileSync(tmp, buildAgent(src, config, files), { mode: 0o700 });
  try {
    const r = await runPython(python, [tmp, "--install", "--yes"], onLine);
    return { ...r, fromSite };
  } finally {
    fs.rmSync(tmp, { force: true }); // the key stays only in the installed copy (0700)
  }
}

function syncNow(python, onLine) {
  return runPython(python, [path.join(dataDir(), AGENT)], onLine);
}

function uninstall(python, onLine) {
  const agent = path.join(dataDir(), AGENT);
  if (!fs.existsSync(agent)) return Promise.resolve({ code: 0, tail: [] });
  return runPython(python, [agent, "--uninstall", "--yes"], onLine);
}

module.exports = { APP, AGENT, INTERVALS, SOURCES, sourcePaths, detectSources, cleanSources, dataDir, cleanEnv, findPython, buildAgent, agentSources, status, install, syncNow, uninstall, readJson };
