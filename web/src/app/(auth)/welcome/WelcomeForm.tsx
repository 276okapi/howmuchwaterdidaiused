"use client";
// "A little about you": gender, age, occupation and litres or gallons, asked once before the first dashboard
// (right after the code from the e-mail). Also the edit form of the Account page.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pick, type Lang } from "@/lib/i18n";
import UnitChoice from "@/components/UnitChoice";
import { AGES, GENDERS, OCCUPATIONS, type Profile } from "@/lib/profile-options";
import type { Unit } from "@/lib/units.mjs";

export default function WelcomeForm({ lang, next, initial, name }: { lang: Lang; next: string; initial: Profile | null; name: string }) {
  const L = pick(lang);
  const router = useRouter();
  const [gender, setGender] = useState(initial?.gender ?? "");
  const [age, setAge] = useState(initial?.age ?? "");
  const [unit, setUnit] = useState<Unit>(initial?.unit ?? "l");
  const [occupation, setOccupation] = useState(initial?.occupation ?? "");
  const [other, setOther] = useState(initial?.occupationOther ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = !!initial;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gender, occupation, occupationOther: other, age, unit }),
    }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      setError(L("Nie udało się zapisać. Spróbuj ponownie.", "Could not save. Try again."));
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <div className="auth-form welcome">
      <h2>
        {editing ? L("Kilka słów o Tobie", "A little about you")
          : name ? L(`Cześć, ${name}! Jeszcze jedno`, `Hi, ${name}! One more thing`) : L("Jeszcze jedno", "One more thing")}
      </h2>
      <p className="lead">
        {L(
          "Dzięki temu pokażemy, jak Twoje zużycie wody wypada na tle osób o podobnej pracy. Innym użytkownikom tego nie pokazujemy.",
          "This lets us show how your water use compares with people in similar work. We don't show it to other users.",
        )}
      </p>
      <form className="stack" onSubmit={onSubmit}>
        <label>
          {L("Płeć", "Gender")}
          <select required value={gender} onChange={e => setGender(e.target.value)}>
            <option value="" disabled>{L("Wybierz…", "Choose…")}</option>
            {GENDERS.map(g => <option key={g.id} value={g.id}>{L(g.pl, g.en)}</option>)}
          </select>
        </label>
        <label>
          {L("Wiek", "Age")}
          <select required value={age} onChange={e => setAge(e.target.value)}>
            <option value="" disabled>{L("Wybierz…", "Choose…")}</option>
            {AGES.map(a => <option key={a.id} value={a.id}>{L(a.pl, a.en)}</option>)}
          </select>
        </label>
        <label>
          {L("Czym się zajmujesz?", "What do you do?")}
          <select required value={occupation} onChange={e => setOccupation(e.target.value)}>
            <option value="" disabled>{L("Wybierz…", "Choose…")}</option>
            {OCCUPATIONS.map(o => <option key={o.id} value={o.id}>{L(o.pl, o.en)}</option>)}
          </select>
        </label>
        {occupation === "other" && (
          <label>
            {L("Napisz krótko, czym", "Tell us briefly what")}
            <input required maxLength={100} value={other} onChange={e => setOther(e.target.value)} autoFocus
              placeholder={L("np. prawnik, fotograf", "e.g. lawyer, photographer")} />
          </label>
        )}
        <div className="welcome-unit">
          <span>{L("W czym pokazywać wodę?", "Show water in")}</span>
          <UnitChoice lang={lang} value={unit} onChange={setUnit} />
          <span className="hint">{L("Zmienisz to w każdej chwili w zakładce Konto.", "You can change this any time on the Account page.")}</span>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy || !gender || !age || !occupation}>
          {busy ? L("Zapisuję…", "Saving…") : editing ? L("Zapisz", "Save") : L("Przejdź do raportu", "Go to my report")}
        </button>
      </form>
      {editing && (
        <p className="back-link"><a href={next}>{L("Anuluj", "Cancel")}</a></p>
      )}
    </div>
  );
}
