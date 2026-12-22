"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pick, type Lang } from "@/lib/i18n";

type State = "enter" | "unknown" | "used" | "expired" | "confirm";

export default function ConnectForm({ lang, code, device, state, returnTo = "/webhook" }: { lang: Lang; code: string; device: string | null; state: State; returnTo?: string }) {
  const L = pick(lang);
  const router = useRouter();
  const [typed, setTyped] = useState(code);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/agent/pair/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (res.ok) setDone(true);
      else setError(L("Kod wygasł albo został już użyty. Poproś aplikację o nowy.", "The code has expired or was already used. Ask the app for a new one."));
    } catch {
      setError(L("Brak połączenia. Spróbuj jeszcze raz.", "No connection. Try again."));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="card connect-card">
        <div className="connect-ok" aria-hidden>✓</div>
        <h2>{L("Połączono", "Connected")}</h2>
        <p>{L("Wróć do aplikacji: za chwilę pokaże kolejny krok. To okno możesz zamknąć.", "Go back to the app: it shows the next step in a moment. You can close this window.")}</p>
        <Link className="btn btn-ghost" href={returnTo}>{returnTo === "/try" ? L("Wróć do raportu", "Back to report") : L("Strona webhooka", "Webhook page")}</Link>
      </section>
    );
  }

  if (state === "confirm") {
    return (
      <section className="card connect-card">
        <p className="muted">{L("Kod w aplikacji", "Code in the app")}</p>
        <div className="connect-code">{code}</div>
        {device && <p className="muted">{L("Komputer", "Computer")}: {device}</p>}
        <p>
          {L(
            "Potwierdzaj tylko kod z własnego komputera. Aplikacja będzie mogła wysyłać statystyki na to konto.",
            "Only confirm a code from your own computer. The app will be able to send stats to this account.",
          )}
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="connect-actions">
          <Link className="btn btn-ghost" href={returnTo}>{L("Anuluj", "Cancel")}</Link>
          <button className="btn btn-primary" onClick={confirm} disabled={busy}>
            {busy ? L("Łączę…", "Connecting…") : L("Połącz", "Connect")}
          </button>
        </div>
      </section>
    );
  }

  const message =
    state === "unknown" ? L("Nie ma takiego kodu. Sprawdź, czy przepisano go dokładnie.", "There is no such code. Check that it was typed exactly.")
    : state === "expired" ? L("Ten kod wygasł. W aplikacji kliknij „Nowy kod”.", "This code has expired. Click “New code” in the app.")
    : state === "used" ? L("Ten kod został już użyty.", "This code was already used.")
    : null;

  return (
    <section className="card connect-card">
      {message && <p className="error" role="alert">{message}</p>}
      <form
        className="connect-enter"
        onSubmit={e => {
          e.preventDefault();
          router.push(`/agent/connect?code=${encodeURIComponent(typed.trim())}`);
        }}
      >
        <label htmlFor="pair-code">{L("Wpisz kod z aplikacji", "Enter the code from the app")}</label>
        <input id="pair-code" value={typed} onChange={e => setTyped(e.target.value.toUpperCase())} placeholder="ABCD-1234" autoComplete="off" maxLength={12} />
        <button className="btn btn-primary" disabled={typed.replace(/[^A-Za-z0-9]/g, "").length !== 8}>{L("Dalej", "Next")}</button>
      </form>
    </section>
  );
}
