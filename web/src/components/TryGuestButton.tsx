"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang } from "@/lib/i18n";

export default function TryGuestButton({
  lang,
  isGuest = false,
  className = "btn btn-ghost",
  label,
}: {
  lang: Lang;
  isGuest?: boolean;
  className?: string;
  label?: string;
}) {
  const L = pick(lang);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (isGuest) {
      router.push("/try");
      return;
    }
    setBusy(true);
    const res = await authClient.signIn.anonymous();
    if (res.error) {
      setBusy(false);
      router.push("/try");
      return;
    }
    router.push("/try");
    router.refresh();
  }

  return (
    <button type="button" className={className} disabled={busy} onClick={onClick}>
      {busy ? L("Chwila…", "One moment…") : label ?? L("Wypróbuj bez konta", "Try without an account")}
    </button>
  );
}
