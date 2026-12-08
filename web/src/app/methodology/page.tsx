// Public page: how water is estimated (numbers read from the same code that computes them).
import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import { getL } from "@/lib/lang";
import { APP_NAME } from "@/lib/brand.mjs";
import { localeAlternates, localePath, ogLocale, seoCopy } from "@/lib/seo";
import { DAY_FLAG_LITRES, TURN_FLAG_LITRES, WATER } from "@/lib/water-core.mjs";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getL();
  const copy = seoCopy(lang);
  return {
    title: copy.methodTitle,
    description: copy.methodDesc,
    alternates: localeAlternates("/methodology", lang),
    openGraph: { title: `${copy.methodTitle} · ${APP_NAME}`, description: copy.methodDesc, url: localePath("/methodology", lang), ...ogLocale(lang) },
  };
}

export default async function MethodologyPage() {
  const { L } = await getL();
  const rows = [
    { name: L("Odpowiedź modelu (wyjście)", "Model answer (output)"), rate: WATER.out, note: L("generowanie tekstu: najwięcej obliczeń", "generating text: the most computation") },
    { name: L("Prompt i kontekst (wejście)", "Prompt and context (input)"), rate: WATER.in, note: L("przetworzenie tekstu wysłanego do modelu", "processing the text sent to the model") },
    { name: L("Zapis do cache", "Cache write"), rate: WATER.cw, note: L("jak wejście", "same as input") },
    { name: L("Odczyt z cache", "Cache read"), rate: WATER.cr, note: L("wielokrotnie tańszy niż ponowne przetworzenie", "many times cheaper than processing again") },
  ];
  const typical = (400 * WATER.out) / 1_000_000; // a 400-token answer, in litres

  return (
    <PublicShell>
      <article className="method">
        <h1>{L("Jak liczymy wodę", "How we estimate water use")}</h1>
        <p className="method-lead">
          {L(
            "Centra danych zużywają wodę na dwa sposoby: do chłodzenia serwerów i pośrednio przy produkcji prądu, który te serwery zasilają. Nie znamy dokładnych liczb dla konkretnego modelu, więc liczymy szacunek: litry na milion tokenów, ten sam dla wszystkich.",
            "Data centres use water in two ways: to cool the servers and, indirectly, to produce the electricity that powers them. Exact figures for a given model are not public, so we use an estimate: litres per million tokens, the same for everybody.",
          )}
        </p>

        <h2>{L("Przelicznik", "The conversion")}</h2>
        <table className="method-table">
          <thead>
            <tr>
              <th scope="col">{L("Rodzaj tokenów", "Kind of tokens")}</th>
              <th scope="col" className="num">{L("Litry / mln tokenów", "Litres / M tokens")}</th>
              <th scope="col">{L("Dlaczego", "Why")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td className="num">{r.rate}</td>
                <td className="muted">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {L(
            `Przykład: odpowiedź o długości 400 tokenów to ok. ${Math.round(typical * 1000)} ml wody. Długa sesja z agentem, który czyta duży projekt, to najczęściej miliony tokenów z cache, dlatego dzień pracy potrafi dać kilkadziesiąt litrów.`,
            `Example: a 400-token answer is about ${Math.round(typical * 1000)} ml of water. A long session with an agent reading a big project is mostly millions of cached tokens, which is why a day of work can add up to tens of litres.`,
          )}
        </p>

        <h2>{L("Skąd te liczby", "Where the numbers come from")}</h2>
        <p>
          {L(
            "Punktem odniesienia jest analiza cyklu życia (LCA) opublikowana przez Mistral AI w 2025 roku: ok. 45 ml wody na odpowiedź o długości 400 tokenów, czyli ok. 110 l na milion tokenów wyjścia. Przyjmujemy 100 l. Wartości dla wejścia i cache wyprowadzamy z tego, ile obliczeń wymagają w porównaniu z generowaniem.",
            "Our reference point is the life-cycle assessment (LCA) published by Mistral AI in 2025: about 45 ml of water per 400-token answer, i.e. about 110 l per million output tokens. We use 100 l. Input and cache rates are derived from how much computation they need compared with generation.",
          )}
        </p>

        <h2>{L("Jak dokładne to jest", "How accurate it is")}</h2>
        <p>
          {L(
            "Niedokładne, i mówimy to wprost. Publiczne dane różnią się nawet o rząd wielkości: zależą od modelu, sprzętu, klimatu w miejscu centrum danych i źródła prądu. Nie wiemy też, w którym centrum danych odpowiedział Twój model. Traktuj wynik jako rząd wielkości, który pozwala porównać dni, osoby i nawyki, a nie jako pomiar.",
            "Not very, and we say so plainly. Public figures differ by up to an order of magnitude: they depend on the model, the hardware, the climate where the data centre is and the power source. We also do not know which data centre answered your model. Treat the result as an order of magnitude for comparing days, people and habits, not as a measurement.",
          )}
        </p>

        <h2>{L("Uczciwy ranking", "A fair ranking")}</h2>
        <ul>
          <li>{L("Wodę liczy serwer, z liczby tokenów. Wartość przysłana przez webhook nie ma wpływu na ranking.", "The server computes water from token counts. A value sent by the webhook does not affect the ranking.")}</li>
          <li>{L(`Prompt powyżej ${TURN_FLAG_LITRES} l albo dzień powyżej ${DAY_FLAG_LITRES.toLocaleString("pl-PL")} l uznajemy za nieprawdopodobny: nie liczy się do rankingu, celów grup ani wspólnego morza, ale widzisz go w swoim raporcie.`, `A prompt above ${TURN_FLAG_LITRES} l or a day above ${DAY_FLAG_LITRES.toLocaleString("en-US")} l counts as implausible: it is left out of the ranking, group goals and the shared sea, but you still see it in your report.`)}</li>
          <li>{L("Ranking oszczędności porównuje litry na prompt, więc liczy się sposób pracy, a nie tylko ilość.", "The efficiency ranking compares litres per prompt, so how you work matters, not just how much.")}</li>
        </ul>

        <h2>{L("Jak zużywać mniej", "How to use less")}</h2>
        <ul>
          <li>{L("Zaczynaj nową rozmowę przy nowym zadaniu: długi kontekst jest wczytywany przy każdym prompcie.", "Start a new conversation for a new task: a long context is read again on every prompt.")}</li>
          <li>{L("Pisz konkretnie, żeby nie poprawiać tego samego kilka razy.", "Be specific so you do not have to correct the same thing several times.")}</li>
          <li>{L("Do prostych pytań wystarczy mniejszy model.", "A smaller model is enough for simple questions.")}</li>
        </ul>

        <p className="method-cta">
          <Link className="btn btn-primary" href="/register">{L("Sprawdź swoje zużycie", "Check your own use")}</Link>
          <Link className="btn btn-ghost" href="/">{L("Strona główna", "Home")}</Link>
        </p>
      </article>
    </PublicShell>
  );
}
