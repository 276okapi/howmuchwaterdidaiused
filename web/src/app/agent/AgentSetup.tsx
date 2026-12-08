"use client";
import { useState } from "react";
import { pick, type Lang, type L as LFn } from "@/lib/i18n";

export type Os = "windows" | "macos" | "linux";
const SYSTEMS: { id: Os; label: string; ready: boolean }[] = [
  { id: "windows", label: "Windows", ready: true },
  { id: "macos", label: "macOS", ready: true },
  { id: "linux", label: "Linux", ready: true },
];
// where the macOS / Linux agent keeps itself after --install
const UNIX_HOME: Record<"macos" | "linux", string> = {
  macos: "~/Library/Application\\ Support/howmuchwaterdidaiused/howmuchwaterdidaiused.py",
  linux: "~/.local/share/howmuchwaterdidaiused/howmuchwaterdidaiused.py",
};

const I = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export type DesktopDownload = { file: string; os: "macos" | "linux"; label: string };

export default function AgentSetup({ lang, desktop, initialOs = "windows" }: { lang: Lang; desktop: DesktopDownload[]; initialOs?: Os }) {
  const L = pick(lang);
  const [os, setOs] = useState<Os>(initialOs);
  const unix = os !== "windows";
  const kind = unix ? "py" : "ps";
  const [tab, setTab] = useState<"installer" | "terminal" | "manual">("installer");
  const [scripts, setScripts] = useState<Record<string, string>>({});
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const script = scripts[kind] ?? null;
  const fileName = unix ? "howmuchwaterdidaiused.py" : "howmuchwaterdidaiused.ps1";
  const scriptUrl = unix ? "/api/agent/script?os=unix" : "/api/agent/script";

  async function loadScript(k: "py" | "ps" = kind) {
    setScriptError(null);
    try {
      const res = await fetch(k === "py" ? "/api/agent/script?os=unix" : "/api/agent/script", { cache: "no-store" });
      const text = await res.text();
      if (res.ok) setScripts(s => ({ ...s, [k]: text }));
      else setScriptError(text || L(`Serwer odpowiedział błędem ${res.status}.`, `The server answered with error ${res.status}.`));
    } catch {
      setScriptError(L("Brak połączenia ze stroną.", "Cannot reach the site."));
    }
  }

  function openManual() {
    setTab("manual");
    if (script === null) loadScript();
  }

  function chooseOs(next: Os) {
    setOs(next);
    if (next === "windows" && tab === "terminal") setTab("installer");
    const k = next === "windows" ? "ps" : "py";
    if (tab === "manual" && !(k in scripts)) loadScript(k);
  }

  function copy() {
    if (!script) return;
    navigator.clipboard.writeText(script).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }

  const lines = script ? script.split("\n").length : 0;

  return (
    <div className="agent-layout">
      <aside className="agent-side">
      <section className="card agent-pick">
        <div>
          <h2>System</h2>
          <div className="choice" role="radiogroup" aria-label="System">
            {SYSTEMS.map(s => (
              <button key={s.id} role="radio" aria-checked={s.id === os} disabled={!s.ready} onClick={() => chooseOs(s.id)}>
                {s.label}
                {!s.ready && <small>{L("wkrótce", "soon")}</small>}
              </button>
            ))}
          </div>
        </div>
      </section>
      <DataScope mode={tab} unix={unix} L={L} />
      <div className="notice" style={{ margin: 0, fontSize: 13 }}>
        <b>{L("Ważne:", "Note:")}</b>{" "}
        {L(
          "Ze względu na architekturę działania narzędzi webhook czyta wyłącznie lokalne logi sesji zapisywane na dysku (np. Claude Code, Codex CLI, Antigravity, Cursor). Zwykłe czaty chmurowe w przeglądarce i aplikacjach (np. claude.ai, zwykły czat Claude Desktop, chatgpt.com) nie zapisują lokalnych transkryptów tokenów na komputerze i nie są zliczane.",
          "Due to how these tools are architected, the webhook only reads local session logs saved on disk (e.g. Claude Code, Codex CLI, Antigravity, Cursor). Regular cloud chats in the browser or desktop apps (e.g. claude.ai, standard Claude Desktop chat, chatgpt.com) do not save local token transcripts on your computer and are not counted.",
        )}
      </div>
      </aside>

      <div className="agent-main">
      <div className="agent-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "installer"} onClick={() => setTab("installer")}>
          {unix ? L("Aplikacja", "App") : L("Instalator", "Installer")}
        </button>
        {unix && (
          <button role="tab" aria-selected={tab === "terminal"} onClick={() => setTab("terminal")}>
            {L("W terminalu", "In the terminal")}
          </button>
        )}
        <button role="tab" aria-selected={tab === "manual"} onClick={openManual}>
          {L("Ręcznie: skopiuj kod", "Manual: copy the code")}
        </button>
      </div>

      {tab === "installer" && unix ? (
        <DesktopSteps os={os as "macos" | "linux"} files={desktop.filter(d => d.os === os)} L={L} onTerminal={() => setTab("terminal")} />
      ) : tab === "terminal" && unix ? (
        <UnixSteps os={os as "macos" | "linux"} L={L} />
      ) : tab === "installer" ? (
        <section className="card agent-tab">
          <ol className="steps">
            <li>
              <h3>{L("Pobierz instalator", "Download the installer")}</h3>
              <p>{L("Klucz Twojego konta jest już w środku, więc nie przekazuj pliku innym.", "Your account key is already inside, so do not pass the file on to others.")}</p>
              <a className="btn btn-primary" href="/api/agent/download?os=windows">{L("Pobierz", "Download")} howmuchwaterdidaiused-setup.exe</a>
            </li>
            <li>
              <h3>{L("Uruchom go", "Run it")}</h3>
              <p>
                {L(
                  "Instalator nie ma jeszcze podpisu cyfrowego, więc Windows może pokazać okno „System Windows chronił ten komputer”. Kliknij wtedy „Więcej informacji”, a potem „Uruchom mimo to”. Uprawnienia administratora nie są potrzebne.",
                  "The installer is not digitally signed yet, so Windows may show “Windows protected your PC”. Click “More info”, then “Run anyway”. No administrator rights are needed.",
                )}
              </p>
            </li>
            <li>
              <h3>{L("Wybierz opcje i kliknij Zainstaluj", "Pick the options and click Install")}</h3>
              <p>
                {L(
                  "Źródła danych, jak często wysyłać dane i co udostępniasz. Instalator ustawia wysyłanie w tle i od razu wysyła pierwsze dane. Ustawienia zmienisz później z menu Start: „howmuchwaterdidaiused”.",
                  "Which data sources to track, how often to send data, and what you share. The installer sets up sending in the background and sends the first data right away. Change the settings later from the Start menu: “howmuchwaterdidaiused”.",
                )}
              </p>
            </li>
          </ol>
        </section>
      ) : (
        <section className="card agent-tab manual">
          {unix ? (
          <div className="todo">
            <div className="todo-item">
              <h3><span className="todo-icon"><svg {...I}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 12v6M9.5 15.5 12 18l2.5-2.5" /></svg></span>{L("Zapisz jako plik", "Save it as a file")}</h3>
              <p><code>howmuchwaterdidaiused.py</code>{L(", w dowolnym folderze. Klucz konta jest już w środku.", ", in any folder. Your account key is already inside.")}</p>
            </div>
            <div className="todo-item">
              <h3><span className="todo-icon"><svg {...I}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>{L("Uruchamiaj co godzinę", "Run it every hour")}</h3>
              <p><code>python3 howmuchwaterdidaiused.py --install</code> {L("ustawi to sam; albo dopisz go do crona z", "sets it up for you; or add it to cron with")} <code>--quiet</code>.</p>
            </div>
            <div className="todo-item">
              <h3><span className="todo-icon"><svg {...I}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg></span>{L("Wybierz, co udostępniasz", "Choose what you share")}</h3>
              <p>{L("Pytanie przy", "Asked by")} <code>--install</code>{L("; domyślnie nic poza liczbami.", "; by default nothing but numbers.")}</p>
            </div>
          </div>
          ) : (
          <div className="todo">
            <div className="todo-item">
              <h3><span className="todo-icon"><svg {...I}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 12v6M9.5 15.5 12 18l2.5-2.5" /></svg></span>{L("Zapisz jako plik", "Save it as a file")}</h3>
              <p><code>howmuchwaterdidaiused.ps1</code> {L("w", "in")} <code>%LOCALAPPDATA%\howmuchwaterdidaiused</code>. {L("Klucz konta jest już w środku.", "Your account key is already inside.")}</p>
            </div>
            <div className="todo-item">
              <h3><span className="todo-icon"><svg {...I}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>{L("Uruchamiaj co godzinę", "Run it every hour")}</h3>
              <p>{L("Np. w Harmonogramie zadań; gotowe polecenie jest na początku kodu.", "For example with Task Scheduler; a ready command is at the top of the code.")}</p>
            </div>
            <div className="todo-item">
              <h3><span className="todo-icon"><svg {...I}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg></span>{L("Wybierz, co udostępniasz", "Choose what you share")}</h3>
              <p>{L("Dwa przełączniki w sekcji", "Two switches in the")} <code>{L("USTAWIENIA", "SETTINGS")}</code>{L(", domyślnie wyłączone.", " section, off by default.")}</p>
            </div>
          </div>
          )}

          <Cadence L={L} />

          <div className="editor">
            <div className="editor-bar">
              <span className="editor-tab">
                <svg {...I} width={14} height={14}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>
                {fileName}
              </span>
              {script && <span className="editor-meta">{lines} {L("linii, z kluczem Twojego konta", "lines, with your account key")}</span>}
              <span className="editor-actions">
                <button className="btn btn-ghost" onClick={copy} disabled={!script}>{copied ? L("Skopiowano", "Copied") : L("Kopiuj", "Copy")}</button>
                <a className="btn btn-ghost" href={`${scriptUrl}${unix ? "&" : "?"}download=1`}>{L("Pobierz plik", "Download file")}</a>
              </span>
            </div>
            {scriptError ? (
              <div className="editor-error">
                <p>{scriptError}</p>
                <button className="btn btn-ghost" onClick={() => loadScript()}>{L("Spróbuj ponownie", "Try again")}</button>
              </div>
            ) : (
              <pre className="editor-code">{script ?? L("Wczytuję kod webhooka…", "Loading the webhook code…")}</pre>
            )}
          </div>

        </section>
      )}
      </div>
    </div>
  );
}

/** How often to run the agent: a log-scale track from 10 minutes to 3 days with the sensible range marked. */
function Cadence({ L }: { L: LFn }) {
  // positions on a log scale 10 min .. 3 days
  const pos = (min: number) => `${((Math.log(min) - Math.log(10)) / (Math.log(4320) - Math.log(10))) * 100}%`;
  return (
    <figure className="cadence" aria-label={L("Jak często uruchamiać webhook", "How often to run the webhook")}>
      <figcaption>
        <b>{L("Jak często?", "How often?")}</b>{" "}
        {L(
          "Najlepiej co godzinę. Częściej niż co 30 minut nie ma sensu, bo webhook wysyła tylko nowe dane, a rzadziej niż raz dziennie sprawi, że Twoje wyniki będą nieaktualne.",
          "Every hour works best. More often than every 30 minutes makes no sense, since the webhook only sends new data, and less than once a day leaves your results out of date.",
        )}
      </figcaption>
      <div className="cadence-track">
        <span className="zone ok" style={{ left: pos(30), width: `calc(${pos(1440)} - ${pos(30)})` }} />
        <span className="pin" style={{ left: pos(60) }} />
      </div>
      <div className="cadence-scale">
        <span className="far" style={{ left: 0 }}>{L("za często", "too often")}</span>
        <span style={{ left: pos(30) }}>{L("co 30 min", "every 30 min")}</span>
        <span className="best" style={{ left: pos(60) }}>{L("co godzinę", "every hour")}<br /><small>{L("zalecane", "recommended")}</small></span>
        <span style={{ left: pos(1440) }}>{L("raz dziennie", "once a day")}</span>
        <span className="far end" style={{ right: 0 }}>{L("za rzadko", "too rarely")}</span>
      </div>
    </figure>
  );
}

/** What the agent sends: always the numbers; prompt text and project names only when switched on. */
function DataScope({ mode, unix, L }: { mode: "installer" | "terminal" | "manual"; unix: boolean; L: LFn }) {
  const always = L(
    ["Czas pracy", "Tokeny", "Model", "Koszt", "Woda", "Przerwania i błędy"],
    ["Working time", "Tokens", "Model", "Cost", "Water", "Interruptions and errors"],
  );
  const optional = [
    {
      name: L("Treść promptów", "Prompt text"),
      how: unix && mode === "installer" ? L("przełącznik w aplikacji", "a switch in the app") : unix ? L("pytanie przy --install", "a question in --install") : mode === "manual" ? <code>shareText = $true</code> : L("pole „Udostępniaj treść promptów”", "the “Share prompt text” option"),
      off: L("Bez niej nie będzie raportów z promptów (najczęstsze słowa, sformułowania, podgląd treści).", "Without it there are no prompt reports (top words, phrases, text preview)."),
    },
    {
      name: L("Nazwy projektów", "Project names"),
      how: unix && mode === "installer" ? L("przełącznik w aplikacji", "a switch in the app") : unix ? L("pytanie przy --install", "a question in --install") : mode === "manual" ? <code>shareProjects = $true</code> : L("pole „Udostępniaj nazwy projektów”", "the “Share project names” option"),
      off: L("Bez nich: „projekt 1”, „projekt 2”… zamiast nazw folderów.", "Without them: “project 1”, “project 2”… instead of folder names."),
    },
  ];
  return (
    <div className="scope">
      <div className="scope-col">
        <h3>{L("Webhook wysyła zawsze", "The webhook always sends")}</h3>
        <ul className="chips">
          {always.map(a => <li key={a}>{a}</li>)}
        </ul>
        <p className="scope-note">{L("Liczby dla każdego promptu. Na komputerze webhook nic nie wyświetla ani nie zapisuje.", "Numbers for each prompt. On your computer the webhook shows and saves nothing.")}</p>
      </div>
      <div className="scope-col">
        <h3>{L("Tylko gdy włączysz", "Only when you switch it on")}</h3>
        {optional.map(o => (
          <div key={o.name} className="opt">
            <span className="switch" aria-hidden><span /></span>
            <div>
              <b>{o.name}</b> <span className="opt-how">{o.how}</span>
              <p>{o.off}</p>
            </div>
          </div>
        ))}
        <p className="scope-note">{L("Anonimizacja odbywa się na komputerze, przed wysłaniem.", "Anonymising happens on your computer, before sending.")}</p>
      </div>
    </div>
  );
}

/** macOS / Linux: download the .py, run one command in the terminal, answer a few questions. */
function DesktopSteps({ os, files, L, onTerminal }: { os: "macos" | "linux"; files: DesktopDownload[]; L: LFn; onTerminal: () => void }) {
  const mac = os === "macos";
  const deb = files.find(f => f.file.endsWith(".deb"))?.file ?? "howmuchwaterdidaiused_*_amd64.deb";
  return (
    <section className="card agent-tab">
      <ol className="steps">
        <li>
          <h3>{L("Pobierz aplikację", "Download the app")}</h3>
          {files.length ? (
            <>
              <p>{mac
                ? L("Wybierz wersję dla swojego Maca (menu Apple → Ten Mac: „Chip Apple” albo „Intel”).", "Pick the version for your Mac (Apple menu → About This Mac: “Apple chip” or “Intel”).")
                : L("AppImage działa w każdej dystrybucji; .deb instaluje się jak zwykły program w Ubuntu i Debianie.", "The AppImage runs on any distribution; the .deb installs like any program on Ubuntu and Debian.")}</p>
              <div className="dl-row">
                {files.map((f, i) => (
                  <a key={f.file} className={i === 0 ? "btn btn-primary" : "btn btn-ghost"} href={`/api/agent/app/${f.file}`}>{f.label}</a>
                ))}
              </div>
            </>
          ) : (
            <p>
              {L("Aplikacja na ten system nie jest jeszcze dostępna do pobrania. Do tego czasu zainstaluj webhook ", "The app for this system is not available for download yet. Until then, set up the webhook ")}
              <button type="button" className="link-btn" onClick={onTerminal}>{L("w terminalu", "in the terminal")}</button>
              {L(": to jedno polecenie.", ": it is one command.")}
            </p>
          )}
        </li>
        <li>
          <h3>{mac ? L("Otwórz ją", "Open it") : L("Uruchom ją", "Run it")}</h3>
          <p>{mac
            ? L("Przeciągnij howmuchwaterdidaiused do Programów i otwórz. Aplikacja nie ma jeszcze podpisu Apple, więc za pierwszym razem kliknij ją prawym przyciskiem → Otwórz → Otwórz.",
                "Drag howmuchwaterdidaiused to Applications and open it. The app is not signed by Apple yet, so the first time right-click it → Open → Open.")
            : L("AppImage: Właściwości → Uprawnienia → „Zezwól na uruchamianie”, albo chmod +x w terminalu. Plik .deb otwórz w Centrum oprogramowania lub: sudo apt install ./" + deb,
                "AppImage: Properties → Permissions → “Allow executing”, or chmod +x in a terminal. Open the .deb in the Software centre, or: sudo apt install ./" + deb)}</p>
        </li>
        <li>
          <h3>{L("Kliknij „Połącz z kontem” i potwierdź kod", "Click “Connect” and confirm the code")}</h3>
          <p>{L("Aplikacja otworzy tę stronę z kodem do potwierdzenia, więc nie trzeba niczego kopiować. Potem wybierz opcje i kliknij Zainstaluj: webhook ustawi wysyłanie w tle i od razu wyśle pierwsze dane.",
                "The app opens this site with a code to confirm, so there is nothing to copy. Then pick the options and click Install: the webhook sets up sending in the background and sends the first data right away.")}</p>
          <p className="muted">{mac
            ? L("Webhook potrzebuje Pythona 3; jeśli go nie ma, aplikacja zaproponuje instalację narzędzi Apple.", "The webhook needs Python 3; if it is missing, the app offers to install Apple's command line tools.")
            : L("Webhook potrzebuje Pythona 3.8 lub nowszego (jest w prawie każdej dystrybucji).", "The webhook needs Python 3.8 or newer (it comes with almost every distribution).")}
            {" "}<a href="/agent/connect">{L("Masz kod z aplikacji? Wpisz go tutaj.", "Have a code from the app? Enter it here.")}</a></p>
        </li>
      </ol>
    </section>
  );
}

function UnixSteps({ os, L }: { os: "macos" | "linux"; L: LFn }) {
  const mac = os === "macos";
  const installCmd = "python3 ~/Downloads/howmuchwaterdidaiused.py --install";
  return (
    <section className="card agent-tab">
      <ol className="steps">
        <li>
          <h3>{L("Pobierz webhook", "Download the webhook")}</h3>
          <p>{L("Jeden plik w Pythonie, bez dodatkowych bibliotek. Klucz Twojego konta jest już w środku, więc nie przekazuj go innym.",
                "One Python file, no extra libraries. Your account key is already inside, so do not pass it on to others.")}</p>
          <a className="btn btn-primary" href="/api/agent/script?os=unix&download=1">{L("Pobierz", "Download")} howmuchwaterdidaiused.py</a>
        </li>
        <li>
          <h3>{L("Uruchom w Terminalu", "Run it in the Terminal")}</h3>
          <p>
            {mac
              ? L("Terminal znajdziesz w Programy → Narzędzia. Jeśli macOS zaproponuje instalację narzędzi dla programistów, zgódź się: to one dają polecenie python3.",
                  "Terminal is in Applications → Utilities. If macOS offers to install the developer tools, accept: they provide the python3 command.")
              : L("python3 jest w prawie każdej dystrybucji. Jeśli go brakuje: sudo apt install python3 (albo dnf / pacman).",
                  "python3 comes with almost every distribution. If it is missing: sudo apt install python3 (or dnf / pacman).")}
          </p>
          <CommandBox cmd={installCmd} L={L} />
          <p className="muted">{L("Plik zapisał się gdzie indziej? Podaj jego ścieżkę zamiast ~/Downloads/…", "Saved it somewhere else? Use its path instead of ~/Downloads/…")}</p>
        </li>
        <li>
          <h3>{L("Odpowiedz na kilka pytań", "Answer a few questions")}</h3>
          <p>
            {L("Z których narzędzi AI wysyłać dane (Claude Code, Codex CLI, Antigravity, Cursor: znalezione na komputerze są zaznaczone), jak często i co udostępniasz. Webhook ustawi wysyłanie w tle ",
               "Which AI tools to send data from (Claude Code, Codex CLI, Antigravity, Cursor: the ones found on the computer are preselected), how often and what you share. The webhook sets up sending in the background ")}
            {mac ? L("(launchd, bez uprawnień administratora)", "(launchd, no admin rights)") : L("(timer systemd albo cron, bez sudo)", "(a systemd timer or cron, no sudo)")}
            {L(" i od razu wyśle pierwsze dane.", " and sends the first data right away.")}
          </p>
          <p className="muted">
            {L("Zmiana ustawień: ", "Change the settings: ")}<code>python3 {UNIX_HOME[os]} --install</code><br />
            {L("Odinstalowanie: ", "Uninstall: ")}<code>python3 {UNIX_HOME[os]} --uninstall</code>
          </p>
        </li>
      </ol>
    </section>
  );
}

function CommandBox({ cmd, L }: { cmd: string; L: LFn }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="cmd-box">
      <code>{cmd}</code>
      <button className="btn btn-ghost" type="button" onClick={() => navigator.clipboard.writeText(cmd).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}>
        {copied ? L("Skopiowano", "Copied") : L("Kopiuj", "Copy")}
      </button>
    </div>
  );
}
