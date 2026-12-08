// The "Ladder" panel: the same ladder of containers and 3D vessel as /bucket on the website
// (web/src/app/bucket/WaterLadder.tsx, bundled into out/webview.js), fed with the local numbers.
import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import type { Lang } from "@/lib/i18n";

export type LadderData = { lang: Lang; today: number; total: number; project: number | null; ready: boolean };

export class LadderViewProvider implements vscode.WebviewViewProvider {
  static readonly id = "howmuchwater.ladder";
  private view: vscode.WebviewView | null = null;
  private data: LadderData | null = null;

  constructor(private readonly extUri: vscode.Uri) {}

  resolveWebviewView(view: vscode.WebviewView) {
    this.view = view;
    const out = vscode.Uri.joinPath(this.extUri, "out");
    view.webview.options = { enableScripts: true, localResourceRoots: [out] };
    view.webview.html = this.html(view.webview, out);
    view.webview.onDidReceiveMessage(m => {
      if (m?.type === "ready") this.post();
      else if (m?.type === "command" && typeof m.command === "string" && m.command.startsWith("howmuchwater.")) {
        void vscode.commands.executeCommand(m.command);
      }
    });
    view.onDidChangeVisibility(() => view.visible && this.post());
    view.onDidDispose(() => (this.view = null));
  }

  update(data: LadderData) {
    this.data = data;
    this.post();
  }

  private post() {
    if (this.view?.visible && this.data) void this.view.webview.postMessage({ type: "data", ...this.data });
  }

  private html(webview: vscode.Webview, out: vscode.Uri) {
    const nonce = randomBytes(16).toString("base64");
    const js = webview.asWebviewUri(vscode.Uri.joinPath(out, "webview.js"));
    const css = webview.asWebviewUri(vscode.Uri.joinPath(out, "webview.css"));
    const csp = [
      "default-src 'none'",
      `script-src 'nonce-${nonce}'`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `img-src ${webview.cspSource} data: blob:`,
      `font-src ${webview.cspSource}`,
    ].join("; ");
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${css}">
</head>
<body>
<div id="root"></div>
<script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
  }
}
