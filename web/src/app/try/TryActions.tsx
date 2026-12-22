"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang } from "@/lib/i18n";

export function TryStartButton({ lang }: { lang: Lang }) {
  const L = pick(lang);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    const res = await authClient.signIn.anonymous();
    if (res.error) {
      setBusy(false);
      setError(L("Nie udało się utworzyć sesji testowej. Spróbuj ponownie.", "Could not start a guest session. Try again."));
      return;
    }
    router.refresh();
  }

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={start}>
        {busy ? L("Chwila…", "One moment…") : L("Rozpocznij bez konta", "Start without an account")}
      </button>
    </>
  );
}

export function TryDeleteButton({ lang }: { lang: Lang }) {
  const L = pick(lang);
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(L("Usunąć tę tymczasową sesję i jej dane?", "Delete this temporary session and its data?"))) return;
    setBusy(true);
    await authClient.deleteAnonymousUser();
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" className="try-reset" disabled={busy} onClick={remove}>
      {busy ? L("Usuwam…", "Deleting…") : L("Usuń sesję testową i dane", "Delete guest session and data")}
    </button>
  );
}
