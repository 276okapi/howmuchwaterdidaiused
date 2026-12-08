// Copies the water conversion shared with the rest of the repository into the extension:
//   ../report/woda.json -> media/woda.json
// The extension package (.vsix) contains only vscode/, so the copy travels with it. When the
// repository file is not there, the copy already in media/ is kept (same rule as web/scripts/copy-shared.mjs).
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.resolve(here, "..", "report", "woda.json");
const dst = path.join(here, "media", "woda.json");
if (existsSync(src)) {
  mkdirSync(path.dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  console.log("report/woda.json -> vscode/media/");
} else if (!existsSync(dst)) {
  console.error("Nie znaleziono ../report/woda.json ani media/woda.json");
  process.exit(1);
}
