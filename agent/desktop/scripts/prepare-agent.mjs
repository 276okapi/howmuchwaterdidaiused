// Copies the Python agent and the counting rules into agent/ (bundled with the app).
// The app takes the newest versions from the site when it can; these are the fallback.
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, "..");
const repo = path.resolve(app, "..", "..");
const out = path.join(app, "agent");
mkdirSync(out, { recursive: true });
for (const [from, name] of [
  [path.join(repo, "agent", "unix", "howmuchwaterdidaiused.py"), "howmuchwaterdidaiused.py"],
  [path.join(repo, "report", "reguly.json"), "reguly.json"],
  [path.join(repo, "report", "woda.json"), "woda.json"],
  [path.join(repo, "report", "ceny.json"), "ceny.json"],
]) {
  copyFileSync(from, path.join(out, name));
}
console.log("agent files ->", out);
