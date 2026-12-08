// The panel's page: WaterLadder from the website, with numbers sent by the extension (postMessage).
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import WaterLadder from "@/app/bucket/WaterLadder";
import { localeOf, pick, type Lang } from "@/lib/i18n";
import "@/app/bucket/bucket.css";
import "./vscode-theme.css";

type Data = { lang: Lang; today: number; total: number; project: number | null; ready: boolean };
declare function acquireVsCodeApi(): { postMessage(m: unknown): void };
const vscode = acquireVsCodeApi();

function App() {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => e.data?.type === "data" && setD(e.data as Data);
    window.addEventListener("message", on);
    vscode.postMessage({ type: "ready" });
    return () => window.removeEventListener("message", on);
  }, []);
  if (!d) return null;
  const L = pick(d.lang);
  const fmt = (n: number) => n.toLocaleString(localeOf(d.lang), { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 });

  if (d.ready && d.total <= 0) {
    return (
      <div className="hm-empty">
        <p>{L("Nie ma jeszcze wody do pokazania.", "No water to show yet.")}</p>
        <p className="muted">
          {L(
            "Rozszerzenie czyta transkrypty Claude Code z ~/.claude/projects. Napisz pierwszy prompt, a licznik ruszy.",
            "The extension reads Claude Code transcripts from ~/.claude/projects. Send your first prompt and the counter starts.",
          )}
        </p>
      </div>
    );
  }
  return (
    <>
      {/* key: a new language re-creates the ladder, so the 3D label and texts follow */}
      <WaterLadder key={d.lang} lang={d.lang} today={d.today} total={d.total} />
      <footer className="hm-foot muted">
        {d.project !== null && (
          <span>
            {L("Ten projekt", "This project")}: <b>{fmt(d.project)} l</b> ·{" "}
          </span>
        )}
        {L("Szacunek z lokalnych transkryptów, bez wysyłania.", "An estimate from local transcripts, nothing is sent.")}{" "}
        <button className="hm-link" onClick={() => vscode.postMessage({ type: "command", command: "howmuchwater.openDashboard" })}>
          {L("Pulpit na stronie", "Dashboard on the website")}
        </button>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
