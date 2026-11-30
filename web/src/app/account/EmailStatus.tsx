"use client";
// The e-mail row on the Account page: confirmed, or a button that sends the confirmation link again.
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang } from "@/lib/i18n";

export default function EmailStatus({ email, verified, lang }: { email: string; verified: boolean; lang: Lang }) {
  const L = pick(lang);
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  if (verified) return <>{email} <span className="badge ok">{L("potwierdzony", "confirmed")}</span></>;
  async function send() {
    setState("busy");
    const res = await authClient.sendVerificationEmail({ email, callbackURL: "/account?verified=1" });
    setState(res.error ? "error" : "sent");
  }
  return (
    <>
      {email} <span className="badge warn">{L("niepotwierdzony", "not confirmed")}</span>
      <br />
      {state === "sent" ? (
        <span className="muted">{L("Wysłaliśmy link. Sprawdź skrzynkę, także folder spam.", "We sent a link. Check your inbox, spam folder too.")}</span>
      ) : (
        <button type="button" className="link-btn" onClick={send} disabled={state === "busy"}>
          {state === "busy" ? L("Wysyłam…", "Sending…") : L("Wyślij link potwierdzający", "Send the confirmation link")}
        </button>
      )}
      {state === "error" && <span className="error"> {L("Nie udało się wysłać. Spróbuj za chwilę.", "Could not send it. Try again in a moment.")}</span>}
    </>
  );
}
