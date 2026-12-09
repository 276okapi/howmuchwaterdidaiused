// Two-column frame for sign-in / sign-up: the left side is a measuring jug that fills
// with water once on page load, with a few words about the app; the form goes right.
import Link from "next/link";
import { APP_NAME } from "@/lib/brand.mjs";
import { getL } from "@/lib/lang";
import { localeOf, type Lang } from "@/lib/i18n";
import LangSwitch from "@/components/LangSwitch";
import HeartIcon from "@/components/HeartIcon";
import Duck from "./Duck";

// one wave period is 600 units wide; the path holds two periods so it can loop by -50%
const WAVE = "M0 30 C150 0 150 60 300 30 S450 0 600 30 S750 60 900 30 S1050 0 1200 30 V80 H0 Z";

// jug graduations every 60 px from the bottom, a label every 0,5 l
const STEP = 60;
const marks = (lang: Lang) => Array.from({ length: 18 }, (_, i) => {
  const n = i + 1;
  return { bottom: n * STEP, label: n % 2 === 0 ? `${(n / 4).toLocaleString(localeOf(lang))} l` : null };
});

function Scale({ className, lang }: { className: string; lang: Lang }) {
  const MARKS = marks(lang);
  return (
    <div className={className} aria-hidden>
      {MARKS.map(m => (
        <div key={m.bottom} className={m.label ? "mark major" : "mark"} style={{ bottom: m.bottom }}>
          {m.label && <span>{m.label}</span>}
        </div>
      ))}
    </div>
  );
}

export default async function AuthShell({
  children,
  mobileFormFirst = false,
}: {
  children: React.ReactNode;
  /** On narrow screens, jump straight to the form (e.g. password reset / onboarding). */
  mobileFormFirst?: boolean;
}) {
  const { lang, L } = await getL();
  return (
    <div className={mobileFormFirst ? "auth auth-mobile-form-first" : "auth"}>
      <aside className="auth-jug" aria-label={L("O aplikacji", "About the app")}>
        <div className="auth-jug-head">
          <div className="auth-brand">
            <span className="auth-drop" aria-hidden />
            {APP_NAME}
          </div>
          {!mobileFormFirst && <LangSwitch lang={lang} className="auth-lang-mobile" />}
        </div>

        <div className="auth-pitch">
          <h1>{L(<>Ile wody zużyła Twoja praca z&nbsp;AI?</>, <>How much water did your AI work&nbsp;use?</>)}</h1>
          <p>
            {L(
              "Każdy prompt to praca serwerów, a serwery chłodzi się wodą. Tracker liczy tokeny zużyte przez asystentów AI na Twoim komputerze i zamienia je na szacunkowe litry, koszt i czas pracy asystenta AI.",
              "Every prompt keeps servers busy, and servers are cooled with water. The tracker counts the tokens your AI assistants use on your computer and turns them into estimated litres, cost and AI assistant time.",
            )}
          </p>
          <ul>
            <li>{L("Treść promptów zostaje u Ciebie. Na serwer trafiają tylko liczby.", "Your prompts stay with you. Only numbers reach the server.")}</li>
            <li>{L("Jeden przelicznik dla wszystkich, więc wyniki da się uczciwie porównać.", "One conversion rate for everyone, so results compare fairly.")}</li>
            <li>{L("Raport dzień po dniu: prompty, tokeny, koszt i woda.", "A day-by-day report: prompts, tokens, cost and water.")}</li>
          </ul>
          {/* the public pages: the home page (/) is this screen, so everything else starts here */}
          <nav className="auth-links" aria-label={L("Więcej o serwisie", "More about the site")}>
            <Link href="/start">{L("O projekcie", "About the project")}</Link>
            <Link href="/about">{L("Co jest w środku", "What's inside")}</Link>
            <Link href="/methodology">{L("Jak liczymy wodę", "How we estimate water")}</Link>
            <Link href="/start#o-nas">{L("Kim jesteśmy", "Who we are")}</Link>
            <Link href="/support" className="auth-link-support"><HeartIcon size={13} />{L("Wesprzyj nas", "Support us")}</Link>
            <Link href="/privacy">{L("Prywatność", "Privacy")}</Link>
          </nav>
          {!mobileFormFirst && (
            <a href="#auth-panel" className="btn btn-primary auth-mobile-cta">
              {L("Zaloguj się", "Sign in")}
            </a>
          )}
        </div>

        <Scale className="auth-scale" lang={lang} />

        <div className="auth-water" aria-hidden>
          <svg className="wave back" viewBox="0 0 1200 80" preserveAspectRatio="none">
            <path d={WAVE} />
          </svg>
          <svg className="wave front" viewBox="0 0 1200 80" preserveAspectRatio="none">
            <path d={WAVE} />
          </svg>
          <div className="auth-body" />
          {/* the same scale again, white, visible only under water */}
          <Scale className="auth-scale under" lang={lang} />
          <p className="auth-note">{L("Przyjmujemy ok. 100 l wody na milion tokenów odpowiedzi modelu. To szacunek.", "We assume about 100 l of water per million output tokens. It is an estimate.")}{" "}<Link href="/methodology">{L("Jak liczymy?", "How?")}</Link></p>
        </div>
        <Duck />
      </aside>

      <main id="auth-panel" className="auth-panel">
        <LangSwitch lang={lang} className="auth-lang" />
        {children}
      </main>
    </div>
  );
}
