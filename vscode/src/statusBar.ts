// The counter in the status bar: "💧 1,24 l", with today / this project / the whole history and the
// next container in the tooltip. A click opens the ladder.
import * as vscode from "vscode";
import type { Lang } from "@/lib/i18n";
import type { Totals } from "./usage/reader";
import { formatter, progress, VESSELS } from "./format";

export type Shown = "today" | "project" | "total" | "hidden";

export class WaterStatusBar implements vscode.Disposable {
  private item = vscode.window.createStatusBarItem("howmuchwater.counter", vscode.StatusBarAlignment.Right, 100);

  constructor() {
    this.item.command = "howmuchwater.openLadder";
  }

  update(t: Totals | null, lang: Lang, shown: Shown, server: string) {
    if (shown === "hidden") return this.item.hide();
    const { L, vol, compare, name } = formatter(lang);
    this.item.name = L("Ile wody zużyło AI", "How much water did AI use");
    if (!t) {
      this.item.text = "💧 …";
      this.item.tooltip = L("Liczę wodę z transkryptów Claude Code…", "Counting water from Claude Code transcripts…");
      return this.item.show();
    }
    const value = shown === "project" ? t.project ?? 0 : shown === "total" ? t.total : t.today;
    this.item.text = `💧 ${vol(value)}`;

    const md = new vscode.MarkdownString(undefined, true);
    md.isTrusted = { enabledCommands: ["howmuchwater.openLadder", "howmuchwater.openDashboard", "workbench.action.openSettings"] };
    md.appendMarkdown(`**${L("Ile wody zużyło AI", "How much water did AI use")}**\n\n`);
    const line = (label: string, l: number) =>
      md.appendMarkdown(`${label}: **${vol(l)}**${l > 0 ? ` = ${compare(l)}` : ""}  \n`);
    line(L("Dzisiaj", "Today"), t.today);
    if (t.project !== null) line(L("Ten projekt", "This project"), t.project);
    line(L("Cała historia", "Whole history"), t.total);
    const p = progress(t.total);
    md.appendMarkdown(
      p.next
        ? `\n$(arrow-up) ${L("Następny zbiornik", "Next container")}: **${name(p.next)}** (${vol(p.next.litres)}), ` +
          `${Math.floor(p.frac * 100)}%, ${L("brakuje", "to go")} ${vol(p.next.litres - t.total)}  \n`
        : `\n${L("Wszystkie zbiorniki napełnione", "All containers filled")} (${VESSELS.length}/${VESSELS.length})  \n`,
    );
    md.appendMarkdown(
      `\n[${L("Drabina", "Ladder")}](command:howmuchwater.openLadder)` +
        (server ? ` · [${L("Pulpit na stronie", "Dashboard on the website")}](command:howmuchwater.openDashboard)` : "") +
        ` · [${L("Ustawienia", "Settings")}](command:workbench.action.openSettings?${encodeURIComponent(JSON.stringify("howmuchwater"))})\n\n`,
    );
    md.appendMarkdown(
      `_${L(
        "Szacunek z lokalnych transkryptów Claude Code (chłodzenie centrum danych i produkcja energii). Nic nie jest wysyłane.",
        "An estimate from local Claude Code transcripts (data centre cooling and power generation). Nothing is sent.",
      )}_`,
    );
    this.item.tooltip = md;
    this.item.show();
  }

  dispose() {
    this.item.dispose();
  }
}
