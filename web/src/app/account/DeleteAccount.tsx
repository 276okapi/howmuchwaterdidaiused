"use client";
// "Delete account": everything goes (prompts, agent key, sessions). Confirmed with the password,
// or for Google/GitHub accounts by typing the e-mail address (Better Auth then needs a recent sign-in).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { pick, type Lang } from "@/lib/i18n";

export default function DeleteAccount({ email, hasPassword, lang }: { email: string; hasPassword: boolean; lang: Lang }) {
  const L = pick(lang);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = hasPassword ? value.length > 0 : value.trim().toLowerCase() === email.toLowerCase();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    const res = await authClient.deleteUser(hasPassword ? { password: value } : {});
    if (res.error) {
      setBusy(false);
      const code = res.error.code || "";
      setError(
        code === "INVALID_PASSWORD" ? L("Nieprawidłowe hasło.", "Wrong password.")
        : code === "SESSION_EXPIRED" || res.error.status === 400 && !hasPassword
          ? L("Ze względów bezpieczeństwa wyloguj się i zaloguj ponownie, a potem usuń konto.", "For your security, sign out and sign in again, then delete the account.")
        : L("Nie udało się usunąć konta. Spróbuj ponownie.", "Could not delete the account. Try again."),
      );
      return;
    }
    router.push("/login?deleted=1");
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
        {L("Usuń konto", "Delete account")}
      </button>
    );
  }
  return (
    <form className="stack delete-form" onSubmit={onSubmit}>
      <label>
        {hasPassword ? L("Podaj hasło, żeby potwierdzić", "Enter your password to confirm") : L(`Wpisz ${email}, żeby potwierdzić`, `Type ${email} to confirm`)}
        <input
          type={hasPassword ? "password" : "text"}
          autoComplete={hasPassword ? "current-password" : "off"}
          value={value}
          onChange={e => setValue(e.target.value)}
          autoFocus
        />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row-btns">
        <button className="btn btn-danger-solid" disabled={!ready || busy}>
          {busy ? L("Usuwam…", "Deleting…") : L("Usuń konto na zawsze", "Delete my account for good")}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setValue(""); setError(null); }}>
          {L("Anuluj", "Cancel")}
        </button>
      </div>
    </form>
  );
}
