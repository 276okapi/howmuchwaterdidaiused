// Copies files shared with the rest of the repository into web/, because on the hosting
// only web/ is uploaded:
//   ../report/report-template.html      -> templates/report-template.html (report on the site)
//   ../agent/windows/{howmuchwaterdidaiused-setup.exe, sync.ps1, register-task.ps1}
//   + ../report/{build-report.ps1, reguly.json, woda.json, ceny.json} -> agent-dist/windows/ (the agent)
// Runs before `npm run dev` and `npm run build`. When the repository files are not there
// (e.g. on the hosting), the copies already in web/ are kept.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(web, "..");

function copy(src, dstDir, name = path.basename(src)) {
  if (!existsSync(src)) return false;
  mkdirSync(dstDir, { recursive: true });
  copyFileSync(src, path.join(dstDir, name));
  return true;
}

// report template
const tplDir = path.join(web, "templates");
if (copy(path.join(repo, "report", "report-template.html"), tplDir)) console.log("report-template.html -> web/templates/");
else if (!existsSync(path.join(tplDir, "report-template.html"))) {
  console.error("Nie znaleziono ../report/report-template.html");
  process.exit(1);
}

// agent (Windows): the installer, core files and on-demand source adapters
const agentSrc = path.join(repo, "agent", "windows");
const agentDst = path.join(web, "agent-dist", "windows");
if (existsSync(agentSrc)) {
  const fromAgent = ["howmuchwaterdidaiused-setup.exe", "sync.ps1", "register-task.ps1"];
  const fromRepo = ["build-report.ps1", "reguly.json", "woda.json", "ceny.json"];
  for (const f of fromAgent) if (!copy(path.join(agentSrc, f), agentDst)) console.warn(`Brak ../agent/windows/${f}`);
  for (const f of fromRepo) if (!copy(path.join(repo, "report", f), agentDst)) console.warn(`Brak ../report/${f} dla agenta`);
  const sourcesSrc = path.join(agentSrc, "sources");
  if (existsSync(sourcesSrc)) {
    for (const f of readdirSync(sourcesSrc).filter(n => n.endsWith(".ps1"))) {
      copy(path.join(sourcesSrc, f), agentDst);
    }
  }
  console.log("agent/windows + skrypty liczące + adaptery -> web/agent-dist/windows/");
} else if (!existsSync(agentDst)) {
  console.warn("Brak ../agent/windows: pobieranie agenta nie będzie działać");
}

// agent (macOS / Linux): one Python file; the site writes the key and the counting rules into it
if (copy(path.join(repo, "agent", "unix", "howmuchwaterdidaiused.py"), path.join(web, "agent-dist", "unix"))) {
  console.log("agent/unix -> web/agent-dist/unix/");
} else if (!existsSync(path.join(web, "agent-dist", "unix", "howmuchwaterdidaiused.py"))) {
  console.warn("Brak ../agent/unix/howmuchwaterdidaiused.py: agent dla macOS / Linux nie będzie działać");
}

// desktop app (macOS / Linux), when it was built here with `cd agent/desktop && npm run dist`
// (or the files were put into agent/desktop/dist/); otherwise AGENT_APP_URL in .env can point to them
const appSrc = path.join(repo, "agent", "desktop", "dist");
// names carry the version (agent/desktop/package.json build config), so take whatever was built
const appFiles = existsSync(appSrc) ? readdirSync(appSrc).filter(f => /\.(dmg|AppImage|deb)$/.test(f)) : [];
const copied = appFiles.filter(f => copy(path.join(appSrc, f), path.join(web, "agent-dist", "desktop")));
if (copied.length) console.log(`agent/desktop/dist (${copied.length}) -> web/agent-dist/desktop/`);
