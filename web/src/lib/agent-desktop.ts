// The desktop app for macOS and Linux (agent/desktop, built locally with `npm run dist`).
// Served from web/agent-dist/desktop/ (copied there from ../agent/desktop/dist by copy-shared,
// or uploaded by hand), or, with AGENT_APP_URL in .env, redirected to <AGENT_APP_URL>/<file>
// (e.g. the files of a GitHub release). Too big to keep in git.
import { existsSync } from "node:fs";
import path from "node:path";

export const DESKTOP_FILES = [
  { file: "howmuchwaterdidaiused-mac-arm64.dmg", os: "macos", pl: "Apple Silicon (M1 i nowsze)", en: "Apple Silicon (M1 and later)" },
  { file: "howmuchwaterdidaiused-mac-x64.dmg", os: "macos", pl: "Intel", en: "Intel" },
  { file: "howmuchwaterdidaiused-linux-x86_64.AppImage", os: "linux", pl: "AppImage (każda dystrybucja)", en: "AppImage (any distribution)" },
  { file: "howmuchwaterdidaiused-linux-amd64.deb", os: "linux", pl: ".deb (Ubuntu, Debian)", en: ".deb (Ubuntu, Debian)" },
] as const;

export type DesktopFile = (typeof DESKTOP_FILES)[number];
export const isDesktopFile = (n: string) => DESKTOP_FILES.some(f => f.file === n);

export const desktopDir = () => path.join(process.cwd(), "agent-dist", "desktop");

export function desktopRemote() {
  return (process.env.AGENT_APP_URL || "").replace(/\/+$/, "") || null;
}

/** Files that can be downloaded now (with the label in the page's language). */
export function availableDesktopFiles() {
  const remote = desktopRemote();
  return DESKTOP_FILES.filter(f => remote || existsSync(path.join(desktopDir(), f.file)));
}
