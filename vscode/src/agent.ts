// The installed agent (agent/unix, agent/windows): the extension does not send anything itself,
// "Send now" runs the agent, which counts with the same rules and sends to the account.
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const APP = "howmuchwaterdidaiused";
/** the address the Windows installer suggests (agent/windows/setup/Setup.cs) */
export const DEFAULT_SERVER = "https://howmuchwaterdidaiused.com";

export type Agent =
  | { kind: "linux"; script: string; server: string }
  | { kind: "windows"; dir: string; server: string };

export function findAgent(): Agent | null {
  if (process.platform === "win32") {
    const dir = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), APP);
    // the installer (agent/windows/setup/Setup.cs) writes config.json and the scheduled task
    if (!existsSync(path.join(dir, "config.json"))) return null;
    return { kind: "windows", dir, server: serverFrom(path.join(dir, "config.json")) };
  }
  const base = process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
  const script = path.join(base, APP, `${APP}.py`);
  if (!existsSync(script)) return null;
  // the agent keeps its settings in config.json next to it; older copies had them inside the script
  return { kind: "linux", script, server: serverFrom(path.join(base, APP, "config.json")) || serverFrom(script) };
}

/** "server" from AGENT_CONFIG (the site writes it into the agent) - only the address, never the key. */
function serverFrom(file: string) {
  try {
    const m = /"server"\s*:\s*"([^"]*)"/.exec(readFileSync(file, "utf8"));
    return m ? m[1].replace(/\/+$/, "") : "";
  } catch {
    return "";
  }
}

/** The command that sends now: the Python agent directly, or the Windows scheduled task. */
export function syncCommand(a: Agent): { cmd: string; args: string[] } {
  if (a.kind === "linux") return { cmd: "python3", args: [a.script] };
  return { cmd: "schtasks.exe", args: ["/Run", "/TN", APP] };
}
