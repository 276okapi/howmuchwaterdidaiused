"use client";
// "Check your inbox": enter the 6-digit code from the e-mail. Used right after sign-up and on the Account page.
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang } from "@/lib/i18n";
import CodeInput from "./CodeInput";

export default function VerifyEmailCode({ email, lang, active = true, onDone, onLater, sendOnMount = false, focusAfter = 0 }: {
  email: string;
  lang: Lang;
  /** false while the panel is hidden (the sign-up slide), so the cooldown starts when it shows */
  active?: boolean;
  onDone: () => void;
  onLater?: () => void;
  /** send a code when the panel opens (Account page); after sign-up the server already sent one */
  sendOnMount?: boolean;
  /** ms to wait before focusing the code boxes (the sign-up slide animation) */
  focusAfter?: number;
}) {
  const L = pick(lang);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [wait, setWait] = useState(0);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (!active) return;
    setWait(60);
    if (sendOnMount) authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
  }, [active, email, sendOnMount]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function verify(otp: string) {
    if (otp.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    const res = await authClient.emailOtp.verifyEmail({ email, otp });
    setBusy(false);
    if (res.error) {
      const c = res.error.code || "";
      setError(c === "OTP_EXPIRED" ? L("Kod wygasł. Wyślij nowy.", "The code has expired. Send a new one.")
        : c === "TOO_MANY_ATTEMPTS" ? L("Za dużo prób. Wyślij nowy kod.", "Too many tries. Send a new code.")
        : L("Nieprawidłowy kod. Sprawdź go i spróbuj jeszcze raz.", "That code is not right. Check it and try again."));
      setCode("");
      return;
    }
    setDone(true);
    setTimeout(onDone, 900);
  }

  async function resend() {
    setError(null);
    setCode("");
    const res = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
    if (res.error) setError(L("Nie udało się wysłać kodu. Spróbuj za chwilę.", "Could not send the code. Try again in a moment."));
    else { setResent(true); setWait(60); }
  }

  if (done) {
    return (
      <div className="verify-done" role="status">
        <span className="verify-check" aria-hidden>✓</span>
        <b>{L("Adres potwierdzony", "Address confirmed")}</b>
      </div>
    );
  }
  return (
    <form className="verify-code" onSubmit={e => { e.preventDefault(); verify(code); }}>
      <p className="lead">
        {L("Wysłaliśmy 6-cyfrowy kod na", "We sent a 6-digit code to")} <b>{email}</b>.{" "}
        {L("Wpisz go poniżej, żeby potwierdzić adres.", "Enter it below to confirm your address.")}
      </p>
      <CodeInput value={code} onChange={setCode} onComplete={verify} disabled={busy} label={L("Kod z e-maila", "Code from the e-mail")} focusAfter={focusAfter} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
        {busy ? L("Sprawdzam…", "Checking…") : L("Potwierdź", "Confirm")}
      </button>
      <p className="verify-help">
        {resent && wait > 0 ? L("Wysłaliśmy nowy kod. ", "We sent a new code. ") : L("Nie ma kodu? Sprawdź spam albo ", "No code? Check spam or ")}
        {wait > 0 ? (
          <span className="muted">{L(`wyślij ponownie za ${wait} s`, `resend in ${wait} s`)}</span>
        ) : (
          <button type="button" className="link-btn" onClick={resend}>{L("wyślij ponownie", "send it again")}</button>
        )}
      </p>
      {onLater && (
        <p className="verify-help"><button type="button" className="link-btn quiet" onClick={onLater}>{L("Zrobię to później", "I'll do it later")}</button></p>
      )}
    </form>
  );
}
