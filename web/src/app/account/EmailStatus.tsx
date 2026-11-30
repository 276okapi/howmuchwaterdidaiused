"use client";
// The e-mail row on the Account page: confirmed, or "Confirm address", which sends a code and asks for it here.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pick, type Lang } from "@/lib/i18n";
import VerifyEmailCode from "@/components/VerifyEmailCode";

export default function EmailStatus({ email, verified, lang }: { email: string; verified: boolean; lang: Lang }) {
  const L = pick(lang);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (verified) return <>{email} <span className="badge ok">{L("potwierdzony", "confirmed")}</span></>;
  return (
    <>
      {email} <span className="badge warn">{L("niepotwierdzony", "not confirmed")}</span>
      <br />
      {open ? (
        <div className="account-verify">
          <VerifyEmailCode email={email} lang={lang} sendOnMount onDone={() => router.refresh()} onLater={() => setOpen(false)} />
        </div>
      ) : (
        <button type="button" className="link-btn" onClick={() => setOpen(true)}>
          {L("Potwierdź adres kodem z e-maila", "Confirm the address with a code by e-mail")}
        </button>
      )}
    </>
  );
}
