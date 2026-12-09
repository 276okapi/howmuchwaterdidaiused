// howmuchwaterdidaiused for VS Code: water of your Claude Code work, counted locally from the
// transcripts (src/usage/reader.ts), shown in the status bar and in the "Ladder" panel.
// Nothing is sent: "Send now" runs the installed agent, which does the sending (agent/).
import * as vscode from "vscode";
import { spawn } from "node:child_process";
import path from "node:path";
import type { Lang } from "@/lib/i18n";
import { DEFAULT_SERVER, findAgent, syncCommand } from "./agent";
import { formatter, progress, VESSELS } from "./format";
import { LadderViewProvider } from "./ladderView";
import { WaterStatusBar, type Shown } from "./statusBar";
import { emptyState, projectsDir, reviveState, scan, totals, type State, type Totals } from "./usage/reader";
import { loadJson, loadRates, saveJson } from "./usage/store";

const UNLOCKED_KEY = "howmuchwater.unlocked";
const POLL_MS = 30_000;
const DEBOUNCE_MS = 1_000;

export async function activate(ctx: vscode.ExtensionContext) {
  const { rates } = await loadRates(vscode.Uri.joinPath(ctx.extensionUri, "media", "woda.json").fsPath);
  const stateFile = vscode.Uri.joinPath(ctx.globalStorageUri, "state.json").fsPath;
  let state: State = reviveState(await loadJson(stateFile), rates);
  let last: Totals | null = null;
  let scanned = false; // until the first scan the counter shows "…"

  const output = vscode.window.createOutputChannel("How much water", { log: true });
  const bar = new WaterStatusBar();
  const ladder = new LadderViewProvider(ctx.extensionUri);
  ctx.subscriptions.push(output, bar, vscode.window.registerWebviewViewProvider(LadderViewProvider.id, ladder));

  const cfg = () => vscode.workspace.getConfiguration("howmuchwater");
  const lang = (): Lang => {
    const v = cfg().get<string>("language", "auto");
    if (v === "pl" || v === "en") return v;
    return vscode.env.language.toLowerCase().startsWith("pl") ? "pl" : "en";
  };
  const server = () => (cfg().get<string>("server", "") || findAgent()?.server || DEFAULT_SERVER).replace(/\/+$/, "");
  const folders = () => (vscode.workspace.workspaceFolders ?? []).filter(f => f.uri.scheme === "file").map(f => f.uri.fsPath);

  function render() {
    if (scanned || Object.keys(state.files).length) last = totals(state, folders());
    bar.update(last, lang(), cfg().get<Shown>("statusBar.value", "today"), server());
    if (last) ladder.update({ lang: lang(), today: last.today, total: last.total, project: last.project, ready: true });
  }

  // a container filled by the history since the last time: a notification (not on the very first count)
  function notifyUnlocks() {
    if (!last) return;
    const { unlocked } = progress(last.total);
    const before = ctx.globalState.get<number>(UNLOCKED_KEY);
    void ctx.globalState.update(UNLOCKED_KEY, unlocked);
    if (before === undefined || unlocked <= before || !cfg().get<boolean>("notifyUnlock", true)) return;
    const { L, name, vol } = formatter(lang());
    const v = VESSELS[unlocked - 1];
    const show = L("Pokaż drabinę", "Show the ladder");
    void vscode.window
      .showInformationMessage(
        L(`💧 Odblokowano: ${name(v)} (${vol(v.litres)}). Tyle wody zużyła już Twoja praca z AI.`,
          `💧 Unlocked: ${name(v)} (${vol(v.litres)}). That is how much water your AI work has used.`),
        show,
      )
      .then(a => a === show && vscode.commands.executeCommand("howmuchwater.openLadder"));
  }

  // ----- counting: one scan at a time, more requests while it runs collapse into one more ------------
  let running: Promise<void> | null = null;
  let again = false;
  async function refresh() {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        const t0 = Date.now();
        try {
          const r = await scan(state, rates);
          scanned = true;
          if (r.changedFiles) {
            await saveJson(stateFile, state);
            output.debug(`scan: ${r.changedFiles} file(s), +${r.newLitres.toFixed(4)} l, ${Date.now() - t0} ms`);
          }
          render();
          notifyUnlocks();
        } catch (e) {
          output.error(`scan failed: ${e instanceof Error ? e.message : String(e)}`);
        }
      } while (again);
    })().finally(() => (running = null));
    return running;
  }
  let timer: NodeJS.Timeout | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), DEBOUNCE_MS);
  };

  // transcripts change outside the workspace: a file watcher on them, plus a slow poll in case the
  // watcher misses something (network drives, watcher limits)
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(projectsDir()), "**/*.jsonl"));
  watcher.onDidChange(soon);
  watcher.onDidCreate(soon);
  const poll = setInterval(() => void refresh(), POLL_MS);
  ctx.subscriptions.push(
    watcher,
    { dispose: () => (clearInterval(poll), clearTimeout(timer)) },
    vscode.window.onDidChangeWindowState(w => w.focused && soon()),
    vscode.workspace.onDidChangeWorkspaceFolders(render),
    vscode.workspace.onDidChangeConfiguration(e => e.affectsConfiguration("howmuchwater") && render()),
  );

  // ----- commands ----------------------------------------------------------------------------------
  ctx.subscriptions.push(
    vscode.commands.registerCommand("howmuchwater.openLadder", () =>
      vscode.commands.executeCommand("workbench.view.extension.howmuchwater"),
    ),
    vscode.commands.registerCommand("howmuchwater.openDashboard", () =>
      vscode.env.openExternal(vscode.Uri.parse(`${server()}/dashboard`)),
    ),
    vscode.commands.registerCommand("howmuchwater.rescan", async () => {
      state = emptyState(rates);
      await refresh();
      const { L, vol } = formatter(lang());
      void vscode.window.showInformationMessage(
        L(`Przeliczono od nowa: ${vol(last?.total ?? 0)} z całej historii.`, `Counted again: ${vol(last?.total ?? 0)} over the whole history.`),
      );
    }),
    vscode.commands.registerCommand("howmuchwater.syncNow", () => syncNow()),
  );

  async function syncNow() {
    const { L } = formatter(lang());
    const agent = findAgent();
    if (!agent) {
      const open = L("Zainstaluj agenta", "Install the agent");
      const a = await vscode.window.showInformationMessage(
        L("Rozszerzenie niczego nie wysyła. Na konto wysyła dane agent, a nie jest zainstalowany na tym komputerze.",
          "The extension sends nothing. The agent sends data to your account, and it is not installed on this computer."),
        open,
      );
      if (a === open) void vscode.env.openExternal(vscode.Uri.parse(`${server()}/agent`));
      return;
    }
    const { cmd, args } = syncCommand(agent);
    output.info(`$ ${cmd} ${args.map(a => (a.includes(" ") ? JSON.stringify(a) : a)).join(" ")}`);
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: L("Wysyłam dane na konto…", "Sending data to your account…") },
      () =>
        new Promise<void>(resolve => {
          const p = spawn(cmd, args, { cwd: agent.kind === "linux" ? path.dirname(agent.script) : agent.dir });
          p.stdout.on("data", d => output.info(String(d).trimEnd()));
          p.stderr.on("data", d => output.warn(String(d).trimEnd()));
          p.on("error", e => {
            output.error(String(e));
            void vscode.window.showErrorMessage(L(`Nie udało się uruchomić agenta: ${e.message}`, `Could not run the agent: ${e.message}`));
            resolve();
          });
          p.on("close", code => {
            if (code === 0) {
              const open = L("Pulpit", "Dashboard");
              void vscode.window
                .showInformationMessage(
                  agent.kind === "windows"
                    ? L("Agent uruchomiony w Harmonogramie zadań.", "The agent was started in Task Scheduler.")
                    : L("Dane wysłane na konto.", "Data sent to your account."),
                  open,
                )
                .then(a => a === open && vscode.commands.executeCommand("howmuchwater.openDashboard"));
            } else {
              output.show(true);
              void vscode.window.showErrorMessage(L(`Agent zakończył się błędem (kod ${code}). Szczegóły w panelu Output.`, `The agent failed (code ${code}). See the Output panel.`));
            }
            resolve();
          });
        }),
    );
  }

  render();
  void refresh();
}

export function deactivate() {}
