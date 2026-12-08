"use client";
// "Show me in the ranking": opt-in under a nickname (never the name or e-mail). Used on /ranking and /account.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pick, type Lang } from "@/lib/i18n";

export default function RankingSettings({
  lang,
  optIn: initialOptIn,
  nickname: initialNick,
}: {
  lang: Lang;
  optIn: boolean;
  nickname: string | null;
}) {
  const L = pick(lang);
  const router = useRouter();
  const [optIn, setOptIn] = useState(initialOptIn);
  const [nick, setNick] = useState(initialNick ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(nextOptIn: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ranking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ optIn: nextOptIn, nickname: nick }),
      });
      const j = (await res.json().catch(() => null)) as { error?: string; errorEn?: string; nickname?: string } | null;
      if (!res.ok) {
        setMsg({ ok: false, text: L(j?.error ?? "Nie udało się zapisać.", j?.errorEn ?? "Could not save.") });
        return;
      }
      setOptIn(nextOptIn);
      if (j?.nickname) setNick(j.nickname);
      setMsg({ ok: true, text: L("Zapisano.", "Saved.") });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="ranking-settings"
      onSubmit={e => {
        e.preventDefault();
        save(optIn);
      }}
    >
      <label className="check-row">
        <input type="checkbox" checked={optIn} disabled={busy} onChange={e => save(e.target.checked)} />
        <span>
          {L("Pokaż mnie w rankingu", "Show me in the ranking")}
          <small className="muted">
            {L(
              "Inni zalogowani zobaczą tylko Twój pseudonim i ilość wody. Bez imienia i e-maila. Możesz to wyłączyć w każdej chwili.",
              "Other signed-in users see only your nickname and water. No name, no e-mail. You can turn it off at any time.",
            )}
          </small>
        </span>
      </label>
      <div className="ranking-nick">
        <label htmlFor="ranking-nick">{L("Pseudonim", "Nickname")}</label>
        <input id="ranking-nick" value={nick} maxLength={32} onChange={e => setNick(e.target.value)} placeholder={L("np. Wodnik", "e.g. Waterbug")} />
        <button type="submit" className="btn btn-ghost" disabled={busy || !nick.trim()}>
          {L("Zapisz", "Save")}
        </button>
      </div>
      {msg && (
        <p className={msg.ok ? "muted" : "error"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
