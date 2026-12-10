// The agent: files in web/agent-dist/windows/ (copied by scripts/copy-shared.mjs).
// The installer (howmuchwaterdidaiused-setup.exe) downloads the agent files below from
// /api/agent/file/<name> at install time; the manual setup shows them for copying.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const AGENT_VERSION = "1.1.1";
export const SETUP_EXE = "howmuchwaterdidaiused-setup.exe";
/** The agent for macOS and Linux: one Python file, with the key and the counting rules written in by the site. */
export const UNIX_AGENT = "howmuchwaterdidaiused.py";
/** Marker after which the site appends {server, apiKey} to the installer (read by Setup.cs). */
export const CONFIG_MARKER = "#AIWT-CONFIG#";

/** Core agent files, in the order shown in the manual setup. */
export const WINDOWS_FILES = [
  { name: "sync.ps1", about: "liczy statystyki, anonimizuje i wysyła je na stronę" },
  { name: "build-report.ps1", about: "wspólny rdzeń liczący statystyki i koszty" },
  { name: "register-task.ps1", about: "ustawia wysyłanie w Harmonogramie zadań (opcjonalnie)" },
  { name: "reguly.json", about: "reguły wykrywania poprawek" },
  { name: "woda.json", about: "przelicznik wody" },
  { name: "ceny.json", about: "ceny modeli (webhook aktualizuje je sam)" },
] as const;

/** On-demand source adapters: downloaded by the Windows orchestrator only for sources selected by the user.
 *  The macOS / Linux agent (UNIX_AGENT) has the same adapters built in, so it downloads nothing extra. */
export const SOURCE_ADAPTERS = [
  { id: "claude-code", name: "Claude Code", windowsFile: "source-claude-code.ps1", ready: true },
  { id: "codex", name: "OpenAI Codex CLI", windowsFile: "source-codex.ps1", ready: true },
  { id: "antigravity", name: "Antigravity", windowsFile: "source-antigravity.ps1", ready: true },
  { id: "cursor", name: "Cursor", windowsFile: "source-cursor.ps1", ready: true },
] as const;

export type AgentFileName =
  | (typeof WINDOWS_FILES)[number]["name"]
  | (typeof SOURCE_ADAPTERS)[number]["windowsFile"]
  | typeof UNIX_AGENT;

// the Python agent too: the desktop app (macOS / Linux) takes the newest one from the site
export const isAgentFile = (n: string): n is AgentFileName =>
  n === UNIX_AGENT ||
  WINDOWS_FILES.some(f => f.name === n) ||
  SOURCE_ADAPTERS.some(s => s.windowsFile === n);

// in a repository checkout (local development) the sources are read directly, so edits show up
// without restarting; on the hosting only the copies in agent-dist/ exist
const REPO_SOURCES: Record<string, string> = {
  "sync.ps1": "agent/windows/sync.ps1",
  "register-task.ps1": "agent/windows/register-task.ps1",
  [SETUP_EXE]: `agent/windows/${SETUP_EXE}`,
  "build-report.ps1": "report/build-report.ps1",
  "reguly.json": "report/reguly.json",
  "woda.json": "report/woda.json",
  "ceny.json": "report/ceny.json",
  "source-claude-code.ps1": "agent/windows/sources/source-claude-code.ps1",
  "source-codex.ps1": "agent/windows/sources/source-codex.ps1",
  "source-antigravity.ps1": "agent/windows/sources/source-antigravity.ps1",
  "source-cursor.ps1": "agent/windows/sources/source-cursor.ps1",
  [UNIX_AGENT]: `agent/unix/${UNIX_AGENT}`,
};

/** Folder with the installers on the server (AGENT_INSTALLERS_DIR in .env, "~/" = home); null when not set. */
export function installersDir() {
  const v = process.env.AGENT_INSTALLERS_DIR?.trim();
  if (!v) return null;
  return path.resolve(v === "~" || v.startsWith("~/") ? path.join(os.homedir(), v.slice(1)) : v);
}

export function readAgentFile(name: AgentFileName | typeof SETUP_EXE) {
  // the Windows installer put into the installers folder wins over the copy built with the site
  const dir = installersDir();
  if (name === SETUP_EXE && dir && existsSync(path.join(dir, SETUP_EXE))) return readFile(path.join(dir, SETUP_EXE));
  if (process.env.NODE_ENV !== "production") {
    const src = path.join(process.cwd(), "..", REPO_SOURCES[name]);
    if (existsSync(src)) return readFile(src);
  }
  return readFile(path.join(process.cwd(), "agent-dist", name === UNIX_AGENT ? "unix" : "windows", name));
}

/** Public address of the site, given to the agent. */
export function publicUrl(req: Request) {
  return (process.env.BETTER_AUTH_URL || new URL(req.url).origin).replace(/\/+$/, "");
}

/** Address of the site when there is no request at hand (page rendering): from .env. */
export function publicUrlFromEnv() {
  return (process.env.BETTER_AUTH_URL || "").replace(/\/+$/, "");
}
