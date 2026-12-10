// howmuchwaterdidaiused for macOS and Linux: connects this computer to an account (a code confirmed
// on the site, no key to copy), lets the user pick the options and installs the Python agent.
"use strict";
const { app, BrowserWindow, ipcMain, shell, safeStorage, Menu, dialog } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const agent = require("./lib/agent");

const DEFAULT_SERVER = "https://howmuchwaterdidaiused.com";
// the site moved: a saved address of the old one is read as the new one
const OLD_SERVER = "https://howmuchwaterdidaiused.sikorajakub.pl";
const migrateServer = s => (s.replace(/\/+$/, "") === OLD_SERVER ? DEFAULT_SERVER : s);
const statePath = () => path.join(app.getPath("userData"), "state.json");
const logPath = () => path.join(app.getPath("userData"), "app.log");

/** Errors go to app.log in the app's folder (kept short), so a problem can be reported. */
function logError(where, e) {
  try {
    const line = `${new Date().toISOString()}  ${where}: ${e && e.stack ? e.stack : String(e)}\n`;
    const p = logPath();
    if (fs.existsSync(p) && fs.statSync(p).size > 256 * 1024) fs.writeFileSync(p, fs.readFileSync(p, "utf8").slice(-64 * 1024));
    fs.appendFileSync(p, line);
  } catch {
    /* nowhere to write */
  }
}

process.on("uncaughtException", e => {
  logError("uncaught", e);
  try {
    dialog.showErrorBox("howmuchwaterdidaiused", `${e && e.message ? e.message : e}\n\n${logPath()}`);
  } catch {
    /* no UI yet */
  }
});
process.on("unhandledRejection", e => logError("unhandled", e));

/** ipcMain.handle that never throws into the window: an error comes back as { error, message }. */
function handle(name, fn) {
  ipcMain.handle(name, async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      logError(name, e);
      return { error: "exception", message: String(e && e.message ? e.message : e), code: -1, tail: [String(e && e.message ? e.message : e)] };
    }
  });
}

// ---------- the app's own state: language, site, the account key ----------
function loadState() {
  let s = agent.readJson(statePath(), {});
  if (!s || typeof s !== "object" || Array.isArray(s)) s = {}; // damaged file: start over
  let apiKey = null;
  try {
    if (s.keyEnc && safeStorage.isEncryptionAvailable()) apiKey = safeStorage.decryptString(Buffer.from(s.keyEnc, "base64"));
    else if (s.key) apiKey = s.key;
  } catch {
    apiKey = null; // the system keychain changed: connect again
  }
  const sysLang = (app.getPreferredSystemLanguages?.()[0] || app.getLocale() || "en").toLowerCase();
  return {
    lang: s.lang === "pl" || s.lang === "en" ? s.lang : sysLang.startsWith("pl") ? "pl" : "en",
    server: typeof s.server === "string" && /^https?:\/\//.test(s.server) ? migrateServer(s.server) : DEFAULT_SERVER,
    apiKey,
    email: s.email || null,
  };
}

function saveState(st) {
  const out = { lang: st.lang, server: st.server };
  if (st.apiKey) {
    if (safeStorage.isEncryptionAvailable()) out.keyEnc = safeStorage.encryptString(st.apiKey).toString("base64");
    else out.key = st.apiKey; // no keychain (some Linux desktops): the file is readable only by this user
  }
  try {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify(out, null, 2), { mode: 0o600 });
  } catch (e) {
    logError("saveState", e); // e.g. a full disk: the app keeps working for this run
  }
}

let state;
let win;
let pairing = null; // { id, secret, server }
let python = null;

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

async function getPython() {
  if (!python) python = await agent.findPython(process.platform, process.env.HOWMUCHWATER_PYTHON);
  return python;
}

function publicState() {
  return {
    lang: state.lang,
    server: state.server,
    defaultServer: DEFAULT_SERVER,
    connected: !!state.apiKey,
    platform: process.platform,
    version: app.getVersion(),
    host: os.hostname(),
    ...agent.status(),
  };
}

// ---------- IPC ----------
handle("state", () => publicState());

handle("set-lang", (_e, lang) => {
  if (lang === "pl" || lang === "en") {
    state.lang = lang;
    saveState(state);
  }
  return publicState();
});

handle("set-server", (_e, server) => {
  const s = String(server || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s/]+/.test(s)) return { error: "bad-server" };
  state.server = s;
  saveState(state);
  return publicState();
});

handle("pair-start", async () => {
  const server = state.server;
  try {
    const r = await fetch(`${server}/api/agent/pair`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ device: `${os.hostname()} (${process.platform === "darwin" ? "macOS" : "Linux"})` }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return { error: r.status === 429 ? "too-many" : "server" };
    const p = await r.json();
    if (!p || typeof p.code !== "string" || typeof p.id !== "string") return { error: "server" };
    pairing = { id: p.id, secret: p.secret, server };
    shell.openExternal(p.url).catch(e => logError("openExternal", e));
    return { code: p.code, url: p.url, expiresIn: p.expiresIn };
  } catch (e) {
    logError("pair-start", e);
    return { error: "offline" };
  }
});

handle("pair-poll", async () => {
  if (!pairing) return { status: "expired" };
  try {
    const r = await fetch(`${pairing.server}/api/agent/pair/${pairing.id}`, {
      headers: { "x-pair-secret": pairing.secret },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const body = await r.json().catch(() => ({}));
    if (body.status === "approved" && body.apiKey) {
      state.apiKey = body.apiKey;
      state.server = pairing.server;
      pairing = null;
      saveState(state);
      return { status: "approved", state: publicState() };
    }
    if (body.status === "expired" || body.status === "unknown") pairing = null;
    return { status: body.status || "pending" };
  } catch {
    return { status: "pending" }; // a short network break: keep waiting
  }
});

handle("open-site", (_e, page) => {
  const allowed = ["/dashboard", "/webhook", "/agent", "/account", "/privacy"];
  shell.openExternal(state.server + (allowed.includes(page) ? page : "/dashboard")).catch(e => logError("openExternal", e));
});

handle("open-pair-url", (_e, url) => {
  if (typeof url === "string" && url.startsWith(state.server + "/agent/connect")) shell.openExternal(url).catch(e => logError("openExternal", e));
});

handle("python", async () => {
  python = null;
  return (await getPython()) || { missing: true, platform: process.platform };
});

handle("install-python-tools", () => {
  // macOS: the system dialog that installs the Command Line Tools (python3 included)
  if (process.platform !== "darwin") return;
  const p = require("node:child_process").spawn("xcode-select", ["--install"], { detached: true, stdio: "ignore" });
  p.on("error", e => logError("xcode-select", e));
  p.unref();
});

handle("install", async (_e, options) => {
  if (!state.apiKey) return { code: -1, tail: ["not connected"] };
  const py = await getPython();
  if (!py) return { code: -1, python: false, tail: [] };
  const r = await agent.install({
    python: py.bin,
    server: state.server,
    apiKey: state.apiKey,
    lang: state.lang,
    options: options || {},
    bundledDir: path.join(__dirname, "agent"),
    workDir: path.join(app.getPath("userData"), "tmp"),
    onLine: l => send("progress", l),
  });
  return { ...r, state: publicState() };
});

handle("sync-now", async () => {
  const py = await getPython();
  if (!py) return { code: -1, python: false, tail: [] };
  const r = await agent.syncNow(py.bin, l => send("progress", l));
  return { ...r, state: publicState() };
});

handle("uninstall", async () => {
  const py = await getPython();
  if (!py) return { code: -1, python: false, tail: [] };
  const r = await agent.uninstall(py.bin, l => send("progress", l));
  return { ...r, state: publicState() };
});

handle("disconnect", () => {
  state.apiKey = null;
  saveState(state);
  return publicState();
});

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 920,
    height: 640,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title: "howmuchwaterdidaiused",
    backgroundColor: "#f9f9f7",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    icon: path.join(__dirname, "ui", "icon.png"),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.once("ready-to-show", () => win.show());
  // nothing from the web inside the window; links go to the browser
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", e => e.preventDefault());
  win.webContents.on("render-process-gone", (_e, d) => logError("renderer", d.reason));
  win.webContents.on("console-message", (ev, level, message) => {
    const l = ev && ev.level !== undefined ? ev.level : level;
    if (l === "error" || l === 3) logError("window", ev && ev.message !== undefined ? ev.message : message);
  });
  win.loadFile(path.join(__dirname, "ui", "index.html"));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    state = loadState();
    if (process.platform !== "darwin") Menu.setApplicationMenu(null);
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on("window-all-closed", () => app.quit());
}
