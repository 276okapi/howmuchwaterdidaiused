"use client";
// "Show off": create a public link with an image of your last 30 days, copy it, or switch it off.
import { useState } from "react";
import { pick, type Lang } from "@/lib/i18n";

export default function ShareCard({ lang, origin, token: initial }: { lang: Lang; origin: string; token: string | null }) {
  const L = pick(lang);
  const [token, setToken] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = token ? `${origin}/share/${token}` : "";

  async function call(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/share", { method });
      if (!res.ok) throw new Error();
      if (method === "POST") setToken(((await res.json()) as { token: string }).token);
      else setToken(null);
    } catch {
      setError(L("Nie udało się. Spróbuj ponownie.", "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="share-card">
        <p className="muted">
          {L(
            "Utwórz link z obrazkiem: ile wody zużyło Twoje AI w ostatnich 30 dniach. Pokażemy Twój pseudonim z rankingu (albo „Ktoś”), nigdy imię ani e-mail. Link możesz w każdej chwili wyłączyć.",
            "Create a link with an image: how much water your AI used in the last 30 days. It shows your ranking nickname (or \"Someone\"), never your name or e-mail. You can switch the link off at any time.",
          )}
        </p>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => call("POST")}>
          {L("Utwórz link", "Create a link")}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="share-card">
      <img className="share-img" src={`/share/${token}/opengraph-image`} alt={L("Podgląd karty", "Card preview")} width={1200} height={630} />
      <div className="share-url">
        <input readOnly value={url} aria-label={L("Link do udostępnienia", "Link to share")} onFocus={e => e.currentTarget.select()} />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}
        >
          {copied ? L("Skopiowano ✓", "Copied ✓") : L("Kopiuj", "Copy")}
        </button>
        <button type="button" className="btn btn-danger" disabled={busy} onClick={() => call("DELETE")}>
          {L("Wyłącz link", "Switch off")}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
