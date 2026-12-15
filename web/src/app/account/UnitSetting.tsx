"use client";
// Account page: switches between litres and gallons, saved at once.
import { useRouter } from "next/navigation";
import { useState } from "react";
import UnitChoice from "@/components/UnitChoice";
import { pick, type Lang } from "@/lib/i18n";
import type { Unit } from "@/lib/units.mjs";

export default function UnitSetting({ lang, unit: initial }: { lang: Lang; unit: Unit }) {
  const L = pick(lang);
  const router = useRouter();
  const [unit, setUnit] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function change(next: Unit) {
    if (next === unit) return;
    const previous = unit;
    setUnit(next);
    setBusy(true);
    setError(false);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ unit: next }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setUnit(previous);
      setError(true);
      return;
    }
    router.refresh(); // the other pages must not come from the router cache in the old unit
  }

  return (
    <>
      <UnitChoice lang={lang} value={unit} onChange={change} disabled={busy} />
      {error && <p className="error" role="alert">{L("Nie udało się zapisać. Spróbuj ponownie.", "Could not save. Try again.")}</p>}
    </>
  );
}
