// The window: connect -> options -> installing -> done (manage). Polish or English, switched at the top.
"use strict";

let lang = "pl";
const T = (pl, en) => (lang === "en" ? en : pl);
const $ = id => document.getElementById(id);

/** h("button", {class: "btn", onclick}, "text", child…) */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

const INTERVALS = [
  ["30m", () => T("co 30 min", "every 30 min"), () => T("co 30 minut", "every 30 minutes")],
  ["1h", () => T("co godzinę", "every hour"), () => T("co godzinę", "every hour")],
  ["6h", () => T("co 6 godzin", "every 6 h"), () => T("co 6 godzin", "every 6 hours")],
  ["1d", () => T("raz dziennie", "once a day"), () => T("raz dziennie", "once a day")],
];
// the same ids as the Python agent (lib/agent.js SOURCES)
const SOURCES = [["claude-code", "Claude Code"], ["codex", "OpenAI Codex CLI"], ["antigravity", "Antigravity"], ["cursor", "Cursor"]];
const intervalText = v => (INTERVALS.find(i => i[0] === v) || INTERVALS[1])[2]();

// ---------- what the window shows ----------
let st = null; // state from the app
let view = "connect"; // connect | code | options | working | done
let pair = null; // { code, url, expiresAt }
let pollTimer = null;
let options = null; // { sources, interval, shareText, shareProjects } being edited
let py = null; // python check result
let work = { title: "", lines: [], result: null, kind: "" };
let error = null;

function chooseView() {
  if (!st.connected) return "connect";
  return st.installed ? "done" : "options";
}

// ---------- left panel ----------
function renderSide() {
  $("side-title").textContent = T("Ile wody zużyła Twoja praca z AI?", "How much water did your AI work use?");
  $("side-text").textContent = T(
    "Każdy prompt to praca serwerów, a serwery chłodzi się wodą. Webhook liczy tokeny na tym komputerze i zamienia je na szacunkowe litry, koszt i czas pracy.",
    "Every prompt keeps servers busy, and servers are cooled with water. The webhook counts the tokens on this computer and turns them into estimated litres, cost and working time.",
  );
  $("side-note").textContent = T(
    "Przyjmujemy ok. 100 l wody na milion tokenów odpowiedzi modelu. To szacunek.",
    "We assume about 100 l of water per million output tokens. It is an estimate.",
  );
  $("side-link-lead").textContent = T("Przejdź na stronę:", "Go to the site:");
  $("side-link").textContent = st.server.replace(/^https?:\/\//, "");
  const g = $("gauge");
  g.replaceChildren();
  const fmt = new Intl.NumberFormat(lang === "en" ? "en-US" : "pl-PL", { maximumFractionDigits: 1 });
  const top = 0, bottom = 100;
  for (let i = 14; i >= 1; i--) {
    const y = top + ((14 - i) / 14) * (bottom - top);
    const major = i % 2 === 0;
    const el = h("div", { class: (major ? "major" : "") + (y > 60 ? " under" : "") }, major ? `${fmt.format(i / 4)} l` : "");
    el.style.top = `${y}%`; // CSSOM, not a style attribute (the page's CSP allows no inline styles)
    g.append(el);
  }
  document.documentElement.lang = lang;
  for (const b of document.querySelectorAll(".lang button")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
}

// ---------- right panel ----------
function render() {
  renderSide();
  const v = $("view");
  const f = $("footer");
  v.replaceChildren();
  f.replaceChildren();
  ({ connect: viewConnect, code: viewCode, options: viewOptions, working: viewWorking, done: viewDone }[view])(v, f);
  // an error message is always brought into view (it can be below the options)
  const err = v.querySelector(".error");
  if (err) err.scrollIntoView({ block: "nearest" });
}

function viewConnect(v, f) {
  let editing = false;
  v.append(
    h("h2", {}, T("Połącz z kontem", "Connect to your account")),
    h("p", { class: "lead" }, T(
      "Aplikacja pokaże kod i otworzy stronę w przeglądarce. Zaloguj się tam i potwierdź kod: komputer dostanie klucz Twojego konta, bez kopiowania czegokolwiek.",
      "The app shows a code and opens the site in your browser. Sign in there and confirm the code: this computer gets your account key, with nothing to copy.",
    )),
    h("p", { class: "muted" }, T("Nie masz konta? Załóżysz je w tym samym oknie przeglądarki.", "No account yet? You can create one in the same browser window.")),
  );
  const serverBox = h("div", { class: "server", hidden: true },
    h("input", { type: "url", id: "server", value: st.server, "aria-label": T("Adres strony", "Site address"), spellcheck: "false" }),
    h("button", { class: "btn", onclick: async () => {
      const r = await window.api.setServer($("server").value);
      if (r.error) { error = T("Podaj adres zaczynający się od https://", "Enter an address starting with https://"); render(); return; }
      st = r; error = null; render();
    } }, T("Zapisz", "Save")),
  );
  v.append(
    h("p", { class: "muted" },
      T("Strona: ", "Site: "), st.server.replace(/^https?:\/\//, ""), " · ",
      h("button", { class: "linkish", onclick: () => { editing = !editing; serverBox.hidden = !editing; if (editing) $("server").focus(); } }, T("zmień", "change")),
    ),
    serverBox,
  );
  if (error) v.append(h("p", { class: "error", role: "alert" }, error));
  f.append(h("span", { class: "grow" }), h("button", { class: "btn primary", onclick: startPair }, T("Połącz z kontem", "Connect")));
}

async function startPair() {
  error = null;
  let r;
  try {
    r = await window.api.pairStart();
  } catch {
    r = { error: "offline" };
  }
  if (r.error) {
    error = r.error === "offline"
      ? T("Nie udało się połączyć ze stroną. Sprawdź internet albo adres strony.", "Could not reach the site. Check the internet connection or the site address.")
      : r.error === "too-many"
        ? T("Za dużo prób. Spróbuj za kilka minut.", "Too many attempts. Try again in a few minutes.")
        : T("Strona odpowiedziała błędem. Spróbuj za chwilę.", "The site answered with an error. Try again in a moment.");
    render();
    return;
  }
  pair = { code: r.code, url: r.url, expiresAt: Date.now() + r.expiresIn * 1000 };
  view = "code";
  render();
  clearInterval(pollTimer);
  pollTimer = setInterval(poll, 2000);
}

async function poll() {
  if (view !== "code") return clearInterval(pollTimer);
  if (Date.now() > pair.expiresAt) {
    clearInterval(pollTimer);
    pair.expired = true;
    render();
    return;
  }
  let r;
  try {
    r = await window.api.pairPoll();
  } catch {
    return; // try again on the next tick
  }
  if (r.status === "approved") {
    clearInterval(pollTimer);
    st = r.state;
    pair = null;
    view = chooseView();
    render();
  } else if (r.status === "expired" || r.status === "unknown") {
    clearInterval(pollTimer);
    pair.expired = true;
    render();
  }
}

function viewCode(v, f) {
  v.append(
    h("h2", {}, T("Potwierdź kod w przeglądarce", "Confirm the code in your browser")),
    h("p", { class: "lead" }, T(
      "Otworzyła się strona „Połącz aplikację z kontem”. Sprawdź, czy pokazuje ten sam kod, i kliknij Połącz.",
      "The “Connect the app to your account” page has opened. Check that it shows the same code and click Connect.",
    )),
    h("div", { class: "code", "aria-label": T("Kod", "Code") }, pair.code),
  );
  if (pair.expired) {
    v.append(h("p", { class: "warn", role: "alert" }, T("Kod wygasł. Poproś o nowy.", "The code has expired. Ask for a new one.")));
  } else {
    v.append(h("div", { class: "waiting" }, h("span", { class: "spinner", "aria-hidden": "true" }), T("Czekam na potwierdzenie…", "Waiting for confirmation…")));
  }
  v.append(h("p", { class: "muted" }, T(
    "Przeglądarka się nie otworzyła? Wejdź na stronę webhooka i wpisz kod ręcznie: ",
    "The browser did not open? Go to the webhook page and type the code: ",
  ), pair.url.replace(/^https?:\/\//, "").replace(/\?.*$/, "")));
  f.append(
    h("button", { class: "btn", onclick: () => { clearInterval(pollTimer); pair = null; view = "connect"; render(); } }, T("Wróć", "Back")),
    h("span", { class: "grow" }),
    pair.expired
      ? h("button", { class: "btn primary", onclick: startPair }, T("Nowy kod", "New code"))
      : h("button", { class: "btn", onclick: () => window.api.openPairUrl(pair.url) }, T("Otwórz stronę ponownie", "Open the page again")),
  );
}

function viewOptions(v, f) {
  options ??= { ...st.options };
  v.append(
    h("h2", {}, st.installed ? T("Ustawienia webhooka", "Webhook settings") : T("Instalacja webhooka", "Webhook setup")),
    h("p", { class: "lead" }, T(
      "Webhook działa w tle i co jakiś czas wysyła statystyki na Twoje konto. Na komputerze nic nie wyświetla i nie zapisuje raportów.",
      "The webhook runs in the background and every so often sends stats to your account. It shows nothing and saves no reports on this computer.",
    )),
    h("h3", {}, T("Źródła danych", "Data sources")),
    h("div", { class: "sources" },
      ...SOURCES.map(([id, name]) => h("label", {},
        h("input", {
          type: "checkbox", checked: options.sources.includes(id),
          onchange: e => {
            options.sources = e.target.checked ? [...options.sources, id] : options.sources.filter(s => s !== id);
            render();
          },
        }),
        name,
        st.detected?.[id] ? null : h("small", {}, T("nie znaleziono", "not found")))),
      ...["Gemini CLI", "GitHub Copilot"].map(n =>
        h("label", { class: "soon" }, h("input", { type: "checkbox", disabled: true }), `${n}  ${T("(wkrótce)", "(soon)")}`)),
    ),
  );
  const missing = SOURCES.filter(([id]) => options.sources.includes(id) && !st.detected?.[id]).map(([, n]) => n);
  if (!options.sources.length) {
    v.append(h("p", { class: "warn", role: "alert" }, T("Wybierz co najmniej jedno źródło.", "Choose at least one source.")));
  } else if (missing.length) {
    v.append(h("p", { class: "warn" }, T(
      `Nie widać jeszcze danych na tym komputerze: ${missing.join(", ")}. Webhook zacznie je wysyłać, gdy się pojawią.`,
      `No data on this computer yet: ${missing.join(", ")}. The webhook starts sending it once it appears.`,
    )));
  }
  const seg = h("div", { class: "seg", role: "group", "aria-label": T("Jak często wysyłać dane", "How often to send data") },
    ...INTERVALS.map(([val, label]) => h("button", {
      type: "button", "aria-pressed": String(options.interval === val),
      onclick: () => { options.interval = val; render(); },
    }, label())));
  v.append(
    h("h3", {}, T("Jak często wysyłać dane", "How often to send data")),
    seg,
    h("p", { class: "muted" }, T(
      "Zalecane: co godzinę. Częściej nie ma sensu, a rzadziej niż raz dziennie wyniki będą nieaktualne.",
      "Recommended: every hour. More often makes no sense, and less than once a day leaves your results out of date.",
    )),
    h("h3", {}, T("Co udostępniasz", "What you share")),
    toggle("shareText", T("Treść promptów", "Prompt text"), T(
      "Bez niej nie będzie raportów z promptów (najczęstsze słowa, sformułowania, podgląd treści).",
      "Without it there are no prompt reports (top words, phrases, text preview).",
    )),
    toggle("shareProjects", T("Nazwy projektów", "Project names"), T(
      "Bez nich: „projekt 1”, „projekt 2”… zamiast nazw folderów.",
      "Without them: “projekt 1”, “projekt 2”… instead of folder names.",
    )),
    h("p", { class: "muted" }, T(
      "Liczby (czas, tokeny, koszt, woda) są wysyłane zawsze. Anonimizacja odbywa się na tym komputerze.",
      "Numbers (time, tokens, cost, water) are always sent. Anonymising happens on this computer.",
    )),
  );
  if (py && py.missing) v.append(pythonMissing());
  if (error) v.append(h("p", { class: "error", role: "alert" }, error));

  f.append(
    st.installed
      ? h("button", { class: "btn", onclick: () => { options = null; error = null; view = "done"; render(); } }, T("Wróć", "Back"))
      : h("button", { class: "linkish", onclick: disconnect }, T("Rozłącz konto", "Disconnect the account")),
    h("span", { class: "grow" }),
    h("button", { class: "btn primary", onclick: doInstall, disabled: !options.sources.length }, st.installed ? T("Zapisz zmiany", "Save changes") : T("Zainstaluj", "Install")),
  );
}

function toggle(key, title, about) {
  const sw = h("button", {
    type: "button", class: "toggle", role: "switch", "aria-checked": String(options[key]), "aria-label": title,
    onclick: e => { e.stopPropagation(); options[key] = !options[key]; render(); },
  });
  return h("div", { class: "opt", onclick: () => { options[key] = !options[key]; render(); } }, sw, h("strong", {}, title), h("span", {}, about));
}

function pythonMissing() {
  const mac = st.platform === "darwin";
  return h("div", {},
    h("p", { class: "error", role: "alert" }, mac
      ? T("Webhook potrzebuje Pythona 3, a na tym Macu go nie ma. Zainstaluj narzędzia Apple (kilka minut), potem kliknij Zainstaluj jeszcze raz.",
          "The webhook needs Python 3, which this Mac does not have. Install Apple's command line tools (a few minutes), then click Install again.")
      : T("Webhook potrzebuje Pythona 3.8 lub nowszego. Zainstaluj go, np.: sudo apt install python3 (Ubuntu/Debian) albo sudo dnf install python3 (Fedora), potem kliknij Zainstaluj jeszcze raz.",
          "The webhook needs Python 3.8 or newer. Install it, e.g. sudo apt install python3 (Ubuntu/Debian) or sudo dnf install python3 (Fedora), then click Install again.")),
    mac ? h("div", { class: "row" }, h("button", { class: "btn", onclick: () => window.api.installPythonTools() }, T("Zainstaluj narzędzia Apple", "Install the command line tools"))) : null,
  );
}

async function doInstall() {
  error = null;
  py = await window.api.python().catch(() => ({ missing: true }));
  if (py.missing) { render(); return; }
  const wasInstalled = st.installed;
  await runWork("install",
    wasInstalled ? T("Zapisuję ustawienia…", "Saving the settings…") : T("Instaluję webhook…", "Installing the webhook…"),
    () => window.api.install(options));
}

async function runWork(kind, title, fn) {
  work = { kind, title, lines: [], result: null };
  view = "working";
  render();
  let r;
  try {
    r = await fn();
  } catch (e) {
    r = { code: -1, tail: [String(e && e.message ? e.message : e)] };
  }
  if (!r || typeof r !== "object") r = { code: -1, tail: [] };
  if (!Array.isArray(r.tail)) r.tail = [];
  if (r.state) st = r.state;
  if (r.python === false) { py = { missing: true }; view = "options"; render(); return; }
  work.result = r;
  if (r.code === 0) {
    options = null;
    view = chooseView();
    render();
  } else {
    render();
  }
}

function viewWorking(v, f) {
  v.append(h("h2", {}, work.result ? T("Coś poszło nie tak", "Something went wrong") : work.title));
  if (!work.result) {
    v.append(h("div", { class: "waiting" }, h("span", { class: "spinner", "aria-hidden": "true" }),
      T("Za pierwszym razem wysyłanie może potrwać kilka minut.", "The first send can take a few minutes.")));
  } else {
    v.append(h("p", { class: "error", role: "alert" }, T(
      "Webhook zakończył się błędem. Szczegóły poniżej; możesz spróbować jeszcze raz.",
      "The webhook stopped with an error. Details below; you can try again.",
    )));
  }
  const log = h("div", { class: "log", id: "log", "aria-live": "polite" }, work.lines.join("\n") || (work.result ? work.result.tail.join("\n") : ""));
  v.append(log);
  log.scrollTop = log.scrollHeight;
  if (work.result) {
    f.append(h("span", { class: "grow" }), h("button", { class: "btn primary", onclick: () => { view = st.installed ? "done" : "options"; render(); } }, T("Wróć", "Back")));
  }
}

function viewDone(v, f) {
  const last = st.lastSync ? new Date(st.lastSync) : null;
  const failed = /błąd|error/i.test(st.lastLog || "");
  v.append(
    h("div", { class: failed ? "badge bad" : last ? "badge ok" : "badge" }, failed
      ? T("Ostatnie wysłanie z błędem: webhook spróbuje ponownie", "The last send had an error: the webhook will try again")
      : last ? T("Webhook działa", "The webhook is running") : T("Webhook zainstalowany", "Webhook installed")),
    h("h2", {}, work.kind === "install" && work.result?.code === 0 ? T("Gotowe", "Done") : T("Webhook na tym komputerze", "The webhook on this computer")),
    h("p", { class: "lead" }, T(
      `Webhook działa w tle i wysyła dane ${intervalText(st.options.interval)}. Nie musisz nic więcej robić, a tę aplikację możesz zamknąć.`,
      `The webhook runs in the background and sends data ${intervalText(st.options.interval)}. There is nothing else to do, and you can close this app.`,
    )),
    h("dl", { class: "facts" },
      h("dt", {}, T("Ostatnie wysłanie", "Last send")),
      h("dd", {}, last ? last.toLocaleString(lang === "en" ? "en-GB" : "pl-PL", { dateStyle: "medium", timeStyle: "short" }) : "—"),
      h("dt", {}, T("Dziennik", "Log")),
      h("dd", {}, (st.lastLog || "—").replace(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\s+/, "")),
      h("dt", {}, T("Źródła", "Sources")),
      h("dd", {}, SOURCES.filter(([id]) => st.options.sources.includes(id)).map(([, n]) => n).join(", ")),
      h("dt", {}, T("Treść promptów", "Prompt text")),
      h("dd", {}, st.options.shareText ? T("udostępniana", "shared") : T("nie", "not shared")),
      h("dt", {}, T("Nazwy projektów", "Project names")),
      h("dd", {}, st.options.shareProjects ? T("udostępniane", "shared") : T("nie", "not shared")),
      h("dt", {}, T("Folder", "Folder")),
      h("dd", {}, st.dir),
    ),
    h("div", { class: "row" },
      h("button", { class: "btn", onclick: syncNow }, T("Wyślij teraz", "Send now")),
      h("button", { class: "btn", onclick: () => { options = { ...st.options }; view = "options"; render(); } }, T("Zmień ustawienia", "Change settings")),
    ),
  );
  if (error) v.append(h("p", { class: "error", role: "alert" }, error));
  f.append(
    h("button", { class: "linkish danger", onclick: doUninstall }, T("Odinstaluj webhook", "Uninstall the webhook")),
    h("span", { class: "grow" }),
    h("button", { class: "btn primary", onclick: () => window.api.openSite("/dashboard") }, T("Otwórz raport", "Open the report")),
  );
}

async function syncNow() {
  error = null;
  py = await window.api.python().catch(() => ({ missing: true }));
  if (py.missing) { error = T("Nie znaleziono Pythona 3.", "Python 3 was not found."); render(); return; }
  await runWork("sync", T("Wysyłam dane…", "Sending data…"), () => window.api.syncNow());
}

async function doUninstall() {
  const sure = confirm(T(
    "Odinstalować webhook? Wysyłanie w tle zostanie wyłączone, a folder webhooka usunięty.\n\nDane wysłane wcześniej zostają na Twoim koncie.",
    "Uninstall the webhook? Background sending stops and the webhook folder is removed.\n\nData sent earlier stays in your account.",
  ));
  if (!sure) return;
  py = await window.api.python().catch(() => ({ missing: true }));
  if (py.missing) { error = T("Nie znaleziono Pythona 3.", "Python 3 was not found."); render(); return; }
  await runWork("uninstall", T("Odinstalowuję…", "Uninstalling…"), () => window.api.uninstall());
}

async function disconnect() {
  const r = await window.api.disconnect().catch(() => null);
  if (r && !r.error) st = r;
  else st = { ...st, connected: false };
  options = null;
  view = "connect";
  render();
}

// ---------- start ----------
// anything unexpected is shown in the window instead of leaving it stuck
function showFatal(msg) {
  error = T("Coś poszło nie tak: ", "Something went wrong: ") + msg;
  try {
    if (view === "working" && !work.result) work.result = { code: -1, tail: [msg] };
    render();
  } catch {
    document.body.textContent = String(msg);
  }
}
window.addEventListener("error", e => showFatal(e.message || String(e.error)));
window.addEventListener("unhandledrejection", e => showFatal(String(e.reason && e.reason.message ? e.reason.message : e.reason)));

window.api.onProgress(line => {
  if (view !== "working") return;
  work.lines.push(line);
  if (work.lines.length > 300) work.lines.shift();
  const log = $("log");
  if (log) {
    log.textContent = work.lines.join("\n");
    log.scrollTop = log.scrollHeight;
  }
});

for (const b of document.querySelectorAll(".lang button")) {
  b.addEventListener("click", async () => {
    const r = await window.api.setLang(b.dataset.lang).catch(() => null);
    if (r && !r.error) st = r;
    else if (st) st = { ...st, lang: b.dataset.lang };
    lang = st.lang;
    render();
  });
}
$("side-link").addEventListener("click", e => { e.preventDefault(); window.api.openSite("/dashboard"); });

(async () => {
  st = await window.api.state();
  if (!st || st.error) {
    document.body.textContent = "howmuchwaterdidaiused: " + ((st && st.message) || "start error");
    return;
  }
  lang = st.lang;
  view = chooseView();
  render();
})();
