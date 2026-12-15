"use client";
// Litres or US gallons: the switch on /welcome and on the Account page.
import { pick, type Lang } from "@/lib/i18n";
import { UNITS, type Unit } from "@/lib/units.mjs";

export default function UnitChoice({ lang, value, onChange, disabled }: { lang: Lang; value: Unit; onChange: (unit: Unit) => void; disabled?: boolean }) {
  const L = pick(lang);
  return (
    <div className="seg" role="radiogroup" aria-label={L("Jednostka wody", "Water unit")}>
      {UNITS.map(u => (
        <button key={u.id} type="button" role="radio" aria-checked={value === u.id} disabled={disabled} onClick={() => onChange(u.id)}>
          {L(u.pl, u.en)}
        </button>
      ))}
    </div>
  );
}
