"use client";
// "Forgot password" (ask for a link by e-mail) and "Set a new password" (from the link).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang } from "@/lib/i18n";

export default function PasswordReset({ mode, lang }: { mode: "request" | "reset"; lang: Lang }) {
  const L = pick(lang);
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const linkError = params.get("error");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    if (mode === "request") {
      const email = String(f.get("email") || "").trim();
      const res = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
      setBusy(false);
      // the same answer whether the address exists or not
      if (res.error && res.error.status !== 404) setError(L("Nie udało się wysłać linku. Spróbuj za chwilę.", "Could not send the link. Try again in a moment."));
      else setDone(true);
      return;
    }
    const res = await authClient.resetPassword({ newPassword: String(f.get("password") || ""), token: token || "" });
    setBusy(false);
    if (res.error) {
      const code = res.error.code || "";
      setError(code === "PASSWORD_TOO_SHORT" ? L("Hasło musi mieć co najmniej 10 znaków.", "The password needs at least 10 characters.")
        : code === "INVALID_TOKEN" ? L("Link wygasł albo był już użyty. Poproś o nowy.", "The link has expired or was already used. Ask for a new one.")
        : L("Nie udało się ustawić hasła. Spróbuj ponownie.", "Could not set the password. Try again."));
      return;
    }
    router.push("/login?reset=1");
  }

  const invalid = mode === "reset" && (!token || linkError);
  return (
    <div className="auth-form">
      <h2>{mode === "request" ? L("Nie pamiętasz hasła?", "Forgot your password?") : L("Ustaw nowe hasło", "Set a new password")}</h2>
      {invalid ? (
        <>
          <p className="lead">{L("Ten link wygasł albo był już użyty. Linki działają przez godzinę.", "This link has expired or was already used. Links work for one hour.")}</p>
          <Link className="btn btn-primary btn-block" href="/forgot-password">{L("Poproś o nowy link", "Ask for a new link")}</Link>
        </>
      ) : done ? (
        <>
          <p className="lead">
            {L(
              "Jeśli to konto istnieje, wysłaliśmy na ten adres link do ustawienia nowego hasła. Sprawdź skrzynkę, także folder spam. Link działa przez godzinę.",
              "If that account exists, we sent a link to set a new password to that address. Check your inbox, spam folder too. The link works for one hour.",
            )}
          </p>
          <Link className="btn btn-ghost btn-block" href="/login">{L("Wróć do logowania", "Back to sign in")}</Link>
        </>
      ) : (
        <>
          <p className="lead">
            {mode === "request"
              ? L("Podaj adres e-mail konta. Wyślemy link do ustawienia nowego hasła.", "Enter your account's e-mail. We'll send a link to set a new password.")
              : L("Po zmianie hasła wylogujemy Cię na wszystkich urządzeniach.", "After the change we sign you out on all devices.")}
          </p>
          <form className="stack" onSubmit={onSubmit}>
            {mode === "request" ? (
              <label>
                E-mail
                <input name="email" type="email" required autoComplete="email" autoFocus />
              </label>
            ) : (
              <label>
                {L("Nowe hasło", "New password")}
                <span className="pw">
                  <input name="password" type={showPw ? "text" : "password"} required minLength={10} autoComplete="new-password" autoFocus />
                  <button type="button" onClick={() => setShowPw(s => !s)} aria-pressed={showPw}>
                    {showPw ? L("Ukryj", "Hide") : L("Pokaż", "Show")}
                  </button>
                </span>
                <span className="hint">{L("Co najmniej 10 znaków.", "At least 10 characters.")}</span>
              </label>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? L("Chwila…", "One moment…") : mode === "request" ? L("Wyślij link", "Send the link") : L("Ustaw hasło", "Set password")}
            </button>
          </form>
          <p className="back-link"><Link href="/login">{L("Wróć do logowania", "Back to sign in")}</Link></p>
        </>
      )}
    </div>
  );
}
