// The desktop app for macOS and Linux (agent/desktop). GitHub Actions builds it
// (.github/workflows/desktop-app.yml) and attaches the files to the GitHub Release of tag v<version>
// (agent/VERSION), so nothing big is kept in the repository or on the server. Downloads go to that release, unless:
//  - AGENT_APP_URL in .env points somewhere else (a folder with the same file names), or
//  - the files are in web/agent-dist/desktop/ (a local build: `cd agent/desktop && npm run dist`).
// File names follow each format's convention and carry the version (set in agent/desktop/package.json):
//   howmuchwaterdidaiused-<v>-macos-<arm64|x64>.dmg, howmuchwaterdidaiused-<v>-linux-x86_64.AppImage,
//   howmuchwaterdidaiused_<v>_amd64.deb (Debian: package_version_arch).
import { existsSync } from "node:fs";
import path from "node:path";
import { AGENT_VERSION } from "./agent";

const APP = "howmuchwaterdidaiused";
const V = AGENT_VERSION;

export const DESKTOP_FILES = [
  { file: `${APP}-${V}-macos-arm64.dmg`, os: "macos", pl: "Apple Silicon (M1 i nowsze)", en: "Apple Silicon (M1 and later)" },
  { file: `${APP}-${V}-macos-x64.dmg`, os: "macos", pl: "Intel", en: "Intel" },
  { file: `${APP}-${V}-linux-x86_64.AppImage`, os: "linux", pl: "AppImage (każda dystrybucja)", en: "AppImage (any distribution)" },
  { file: `${APP}_${V}_amd64.deb`, os: "linux", pl: ".deb (Ubuntu, Debian)", en: ".deb (Ubuntu, Debian)" },
] as const;

export type DesktopFile = (typeof DESKTOP_FILES)[number];
export const isDesktopFile = (n: string) => DESKTOP_FILES.some(f => f.file === n);

export const desktopDir = () => path.join(process.cwd(), "agent-dist", "desktop");

/** The GitHub Release of this version (tag v<version>, see the workflow above): the file names carry the
 *  version, so the link points at that release, not at "latest". */
export const DEFAULT_APP_URL = `https://github.com/276okapi/howmuchwaterdidaiused/releases/download/v${V}`;

export function desktopRemote() {
  const v = process.env.AGENT_APP_URL;
  if (v === "off") return null; // only local files
  return (v || DEFAULT_APP_URL).replace(/\/+$/, "");
}

/** Files that can be downloaded now (with the label in the page's language). */
export function availableDesktopFiles() {
  const remote = desktopRemote();
  return DESKTOP_FILES.filter(f => remote || existsSync(path.join(desktopDir(), f.file)));
}
