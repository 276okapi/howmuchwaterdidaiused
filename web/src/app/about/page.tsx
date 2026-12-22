import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import TryGuestButton from "@/components/TryGuestButton";
import { getSession } from "@/lib/auth";
import { getL } from "@/lib/lang";
import type { L as LFn } from "@/lib/i18n";
import { APP_NAME } from "@/lib/brand.mjs";
import { jsonLdScript, localeAlternates, localePath, ogLocale, seoCopy, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getL();
  const copy = seoCopy(lang);
  return {
    title: copy.aboutTitle,
    description: copy.aboutDesc,
    alternates: localeAlternates("/about", lang),
    openGraph: {
      title: `${copy.aboutTitle} · ${APP_NAME}`,
      description: copy.aboutDesc,
      url: localePath("/about", lang), ...ogLocale(lang),
    },
  };
}

const I = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const features = (L: LFn) => [
  {
    name: L("Pulpit", "Dashboard"),
    icon: <svg {...I}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>,
    text: L("Wszystko najważniejsze na jednym ekranie.", "Everything important on one screen."),
    points: [
      L("liczba promptów, aktywne dni, czas pracy asystenta AI i szacowany koszt", "prompts, active days, AI assistant time and estimated cost"),
      L("ile wody zużyła Twoja praca, w litrach i butelkach", "how much water your work used, in litres and bottles"),
      L("kalendarz aktywności i wykres promptów dzień po dniu", "an activity calendar and a day-by-day prompt chart"),
      L("zestawienie projektów", "a breakdown by project"),
    ],
  },
  {
    name: L("Dni", "Days"),
    icon: <svg {...I}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
    text: L("Szczegóły wybranego dnia.", "The details of any day."),
    points: [
      L("oś czasu: od wysłania promptu do ostatniej odpowiedzi", "a timeline: from sending a prompt to the last answer"),
      L("lista promptów dnia z czasem, tokenami, kosztem i wodą", "the day's prompts with time, tokens, cost and water"),
      L("przerwania, błędy i prompty, które trzeba było poprawiać", "interruptions, errors and prompts you had to correct"),
    ],
  },
  {
    name: L("Prompty", "Prompts"),
    icon: <svg {...I}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg>,
    text: L("Jak piszesz do asystenta.", "How you write to your assistant."),
    points: [
      L("najczęstsze słowa i sformułowania", "your most common words and phrases"),
      L("pytania, wklejki, pory dnia", "questions, pasted text, time of day"),
      L("statystyki tekstu działają tylko wtedy, gdy udostępnisz treść promptów", "text stats work only if you share your prompt text"),
    ],
  },
  {
    name: "Webhook",
    icon: <svg {...I}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4M12 7v5M9.5 9.5 12 12l2.5-2.5" /></svg>,
    text: L("Mały program, który zbiera dane z Twojego komputera.", "A small program that collects data on your computer."),
    points: [
      L("instalator dla Windows, aplikacja dla macOS i Linuksa albo jedno polecenie w terminalu", "a Windows installer, a macOS / Linux app, or one terminal command"),
      L("Claude Code, Codex i Cursor naraz", "Claude Code, Codex and Cursor at once"),
      L("sam wybierasz, jak często wysyła dane", "you choose how often it sends data"),
      L("treść promptów i nazwy projektów tylko za Twoją zgodą", "prompt text and project names only with your consent"),
    ],
  },
  {
    name: L("Ranking", "Ranking"),
    icon: <svg {...I}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" /></svg>,
    text: L("Wszyscy razem napełniamy jedno morze.", "Together we fill one sea."),
    points: [
      L("kto zużył najwięcej wody, a kto pracuje najoszczędniej", "who used the most water, and who works most efficiently"),
      L("tylko jeśli chcesz, i tylko pod pseudonimem", "only if you want, and only under a nickname"),
      L("woda liczona na serwerze, jednym przelicznikiem dla wszystkich", "water computed on the server, one conversion for everybody"),
    ],
  },
  {
    name: L("Grupy", "Groups"),
    icon: <svg {...I}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><circle cx="17.5" cy="17.5" r="3.5" /></svg>,
    text: L("Wspólny cel ze znajomymi albo zespołem.", "A shared goal with friends or your team."),
    points: [
      L("napełnijcie razem wannę, basen albo własną liczbę litrów", "fill a bathtub, a pool or your own amount together"),
      L("właściciel decyduje, czy członkowie widzą swoje statystyki", "the owner decides whether members see each other's stats"),
      L("każdy może ukryć własne liczby", "everyone can hide their own numbers"),
    ],
  },
  {
    name: L("Konto", "Account"),
    icon: <svg {...I}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>,
    text: L("Twoje dane i bezpieczeństwo.", "Your details and security."),
    points: [
      L("logowanie e-mailem, przez Google albo GitHub", "sign in with e-mail, Google or GitHub"),
      L("klucz webhooka i jego wymiana, jeśli wyciekł", "your webhook key, and replacing it if it leaks"),
      L("motyw jasny, ciemny albo jak w systemie", "light, dark or system theme"),
    ],
  },
];

export default async function AboutPage() {
  const session = await getSession().catch(() => null);
  const isGuest = Boolean((session?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous);
  const { lang, L } = await getL();
  const copy = seoCopy(lang);
  const origin = siteUrl().origin;
  const FEATURES = features(L);
  const ld = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: APP_NAME,
    url: `${origin}/about`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Windows, macOS, Linux",
    inLanguage: lang === "en" ? "en" : "pl",
    description: copy.aboutDesc,
    offers: { "@type": "Offer", price: "0", priceCurrency: "PLN" },
    author: [
      { "@type": "Person", name: "Jakub Sikora", url: "https://sikorajakub.pl/" },
      { "@type": "Person", name: "Piotr Sokolski", url: "https://asujamuto.pl/" },
    ],
  };
  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />
      <section className="about-hero">
        <h1>{L("Ile wody zużyła Twoja praca z AI?", "How much water did your AI work use?")}</h1>
        <p>
          {L(
            "Każdy prompt to praca serwerów, a serwery chłodzi się wodą. Możesz wypróbować narzędzie od razu bez logowania — kliknij przycisk poniżej, pobierz webhook i zobacz swój pulpit. Po założeniu konta odblokujesz pełne raporty (dni, prompty), ranking, grupy i dostęp z innych urządzeń.",
            "Every prompt keeps servers busy, and servers are cooled with water. You can try the tool right away without signing in — click the button below, download the webhook and see your dashboard overview. Creating an account unlocks full reports (days, prompts), rankings, groups and cross-device access.",
          )}
        </p>
      </section>

      <ol className="about-steps">
        <li><b>{L("Wypróbuj bez konta albo załóż konto", "Try without an account or sign up")}</b><span>{L("Od razu jako gość albo e-mailem, przez Google lub GitHub.", "Right away as a guest, or with e-mail, Google or GitHub.")}</span></li>
        <li><b>{L("Zainstaluj webhook", "Install the webhook")}</b><span>{L("Na komputerze, na którym pracujesz z asystentem: Windows, macOS albo Linux. Zajmuje to minutę.", "On the computer where you work with your assistant: Windows, macOS or Linux. It takes a minute.")}</span></li>
        <li><b>{L("Oglądaj raport", "Watch your report")}</b><span>{L("Webhook wysyła dane w tle, a raport aktualizuje się sam. W trybie bez konta założysz konto później prosto z panelu obok.", "The webhook sends data in the background and the report updates itself. In guest mode you can create an account later right from the sidebar.")}</span></li>
      </ol>

      <h2 className="about-h2">{L("Co znajdziesz po zalogowaniu", "What you get after signing in")}</h2>
      <div className="features">
        {FEATURES.map(f => (
          <article key={f.name} className="feature">
            <div className="feature-head">
              <span className="feature-icon">{f.icon}</span>
              <h3>{f.name}</h3>
            </div>
            <p>{f.text}</p>
            <ul>{f.points.map(p => <li key={p}>{p}</li>)}</ul>
          </article>
        ))}
      </div>

      <section className="about-us" aria-labelledby="about-us-heading">
        <h2 id="about-us-heading" className="about-h2">{L("O nas", "About us")}</h2>
        <p>
          <span>
            Jakub Sikora (
            <a href="https://sikorajakub.pl/" target="_blank" rel="noopener noreferrer">sikorajakub.pl</a>)
          </span>
          <span className="about-us-sep" aria-hidden="true">·</span>
          <span>
            Piotr Sokolski (
            <a href="https://asujamuto.pl/" target="_blank" rel="noopener noreferrer">asujamuto.pl</a>)
          </span>
          <span className="about-us-sep" aria-hidden="true">·</span>
          <Link href="/start#o-nas">{L("Kim jesteśmy i dlaczego to robimy", "Who we are and why we do this")}</Link>
        </p>
      </section>

      <div className="about-cta">
        {session && !isGuest ? (
          <Link className="btn btn-primary" href="/dashboard">{L("Przejdź do raportu", "Go to your report")}</Link>
        ) : (
          <>
            <Link className="btn btn-primary" href="/register">{L("Załóż konto", "Create an account")}</Link>
            <TryGuestButton lang={lang} isGuest={isGuest} />
            <Link className="btn btn-ghost" href="/login">{L("Zaloguj się", "Sign in")}</Link>
          </>
        )}
        <Link className="btn btn-ghost" href="/methodology">{L("Jak liczymy wodę", "How we estimate water")}</Link>
        <Link className="btn btn-ghost" href="/privacy">{L("Polityka prywatności", "Privacy policy")}</Link>
      </div>
    </PublicShell>
  );
}
