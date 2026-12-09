// The desktop app for macOS and Linux (agent/desktop). GitHub Actions builds it
// (.github/workflows/desktop-app.yml) and attaches the files to the GitHub Release of tag v<version>
// (agent/VERSION), so nothing big is kept in the repository or on the server. Where a download comes from:
//  1. a folder on this server: AGENT_INSTALLERS_DIR in .env (e.g. ~/instalki, outside the repository, so
//     deploys never touch it), otherwise web/agent-dist/desktop/ (a local build: `cd agent/desktop && npm run dist`),
//  2. AGENT_APP_URL in .env: any public folder with the same file names ("off": only 1.),
//  3. AGENT_RELEASES_TOKEN in .env: the release of a private repository (AGENT_RELEASES_REPO), through
//     a short-lived signed GitHub link (src/lib/github-release.mjs),
//  4. otherwise the public GitHub release of the repository.
// File names follow each format's convention and carry the version (set in agent/desktop/package.json):
//   howmuchwaterdidaiused-<v>-macos-<arm64|x64>.dmg, howmuchwaterdidaiused-<v>-linux-x86_64.AppImage,
//   howmuchwaterdidaiused_<v>_amd64.deb (Debian: package_version_arch).
import "server-only"; // uses AGENT_RELEASES_TOKEN: the build fails if a browser component imports this
import { existsSync } from "node:fs";
import path from "node:path";
import { AGENT_VERSION, installersDir } from "./agent";
import { releaseDownloadUrl } from "./github-release.mjs";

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

export const desktopDir = () => installersDir() ?? path.join(process.cwd(), "agent-dist", "desktop");

/** GitHub repository with the releases ("owner/name"). */
export const releasesRepo = () => process.env.AGENT_RELEASES_REPO || "276okapi/howmuchwaterdidaiused";
/** Release of this version (tag v<version>, see the workflow above): the file names carry the version. */
export const RELEASE_TAG = `v${V}`;

const releasesToken = () => (process.env.AGENT_APP_URL === "off" ? null : process.env.AGENT_RELEASES_TOKEN || null);

/** Public folder the files are redirected to (2. or 4. above); null with a token or with "off". */
export function desktopRemote() {
  const v = process.env.AGENT_APP_URL;
  if (v === "off") return null; // only local files
  if (v) return v.replace(/\/+$/, "");
  if (releasesToken()) return null; // private repository: signed links instead
  return `https://github.com/${releasesRepo()}/releases/download/${RELEASE_TAG}`;
}

/** Where to send the user for `file` when it is not on this server; null when it is not available. */
export async function desktopDownloadUrl(file: string): Promise<string | null> {
  const remote = desktopRemote();
  if (remote) return `${remote}/${encodeURIComponent(file)}`;
  const token = releasesToken();
  if (token) return releaseDownloadUrl(releasesRepo(), RELEASE_TAG, file, token);
  return null;
}

/** Files that can be downloaded now (with the label in the page's language). */
export function availableDesktopFiles() {
  const elsewhere = !!(desktopRemote() || releasesToken());
  return DESKTOP_FILES.filter(f => elsewhere || existsSync(path.join(desktopDir(), f.file)));
}
