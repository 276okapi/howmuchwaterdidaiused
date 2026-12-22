// /start: what the site is, how it works, who we are (the home page, /, is the sign-in screen).
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import { getSession } from "@/lib/auth";
import { getGlobalStats, type GlobalStats } from "@/lib/global-stats";
import { getL } from "@/lib/lang";
import { localeOf } from "@/lib/i18n";
import { APP_NAME } from "@/lib/brand.mjs";
import { jsonLdScript, localePath, seoCopy, siteUrl } from "@/lib/seo";
import { fmtWater } from "@/lib/units.mjs";
import HeartIcon from "@/components/HeartIcon";
import HeroGlass from "@/components/HeroGlass";
import LandingSide from "@/components/LandingSide";
import TryGuestButton from "@/components/TryGuestButton";

const I = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

// TODO(autorzy): uzupełnijcie / poprawcie opisy, dodajcie zdjęcia (public/team/*.jpg) jeśli chcecie.
const TEAM = [
  { name: "Jakub Sikora", url: "https://sikorajakub.pl/", site: "sikorajakub.pl" },
  { name: "Piotr Sokolski", url: "https://asujamuto.pl/", site: "asujamuto.pl" },
];

/** The shared-sea counter on the landing page appears above this many people with data. */
const SEA_MIN_USERS = 100;

export default async function LandingPage() {
  const [{ lang, L }, session] = await Promise.all([getL(), getSession().catch(() => null)]);
  const isGuest = Boolean((session?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous);
  const loc = localeOf(lang);
  const copy = seoCopy(lang);
  // the page must render even when the database is down: the counter is optional
  const stats: GlobalStats | null = await getGlobalStats().catch(() => null);
  const pct = stats?.sea.pct ?? 0;
  // the shared-sea counter shows up only once enough people send data: small numbers look empty
  const showSea = !!stats && stats.totalLitres > 0 && stats.activeUsers > SEA_MIN_USERS;

  const ld = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: APP_NAME,
    url: `${siteUrl().origin}${localePath("/start", lang)}`,
    description: copy.startDesc,
    inLanguage: lang === "en" ? "en" : "pl",
    author: TEAM.map(t => ({ "@type": "Person", name: t.name, url: t.url })),
  };

  const faq = [
    {
      q: L("Czy widzicie treść moich promptów?", "Can you see my prompts?"),
      a: L(
        "Nie. Webhook liczy wszystko na Twoim komputerze i wysyła tylko liczby: tokeny, czas, model. Treść promptów i nazwy projektów wysyła wyłącznie wtedy, gdy sam się na to zgodzisz przy instalacji, i widzisz je tylko Ty.",
        "No. The webhook counts everything on your computer and sends only numbers: tokens, time, model. It sends prompt text and project names only if you agree during installation, and only you see them.",
      ),
    },
    {
      q: L("Czy to spowalnia komputer?", "Does it slow my computer down?"),
      a: L(
        "Nie. Webhook uruchamia się co jakiś czas (sam wybierasz, jak często), czyta lokalne logi asystenta i kończy pracę po kilku sekundach.",
        "No. The webhook runs from time to time (you choose how often), reads your assistant's local logs and finishes within seconds.",
      ),
    },
    {
      q: L("Z jakimi narzędziami działa?", "Which tools does it support?"),
      a: L(
        "Claude Code, Codex i Cursor, na Windows, macOS i Linuksie. Jeden webhook zbiera dane ze wszystkich naraz.",
        "Claude Code, Codex and Cursor, on Windows, macOS and Linux. One webhook collects data from all of them.",
      ),
    },
    {
      q: L("Na ile to dokładne?", "How accurate is it?"),
      a: L(
        "To szacunek: liczba tokenów jest dokładna, ale ilość wody na token różni się między centrami danych nawet kilkukrotnie. Dlatego używamy jednego przelicznika dla wszystkich i opisujemy go otwarcie.",
        "It is an estimate: token counts are exact, but water per token varies several-fold between data centres. That is why we use one conversion for everybody and describe it openly.",
      ),
    },
    {
      q: L("Czy muszę zakładać konto, żeby sprawdzić swoje dane?", "Do I need an account to see my data?"),
      a: L(
        "Nie. Kliknij „Wypróbuj bez konta” — trafisz od razu do pobierania webhooka i zobaczysz podgląd pulpitu. Sesja zapisuje się w ciasteczku przeglądarki, a jeśli zechcesz odblokować pełne raporty (dni, prompty) i dostęp z innych urządzeń, możesz założyć konto prosto z panelu obok wykresów bez ponownej instalacji.",
        "No. Click \"Try without an account\" to jump straight to downloading the webhook and viewing your dashboard overview. Your session is saved in a browser cookie, and if you want full reports (days, prompts) and cross-device access, you can create an account right from the sidebar next to your stats without reinstalling.",
      ),
    },
    {
      q: L("Ile to kosztuje?", "How much does it cost?"),
      a: L(
        "Nic. Projekt jest darmowy i niekomercyjny. Jeśli Ci się przydaje, możesz nas wesprzeć dobrowolną wpłatą (zakładka „Wesprzyj nas”).",
        "Nothing. The project is free and non-commercial. If you find it useful, you can support us with a voluntary donation (see \"Support us\").",
      ),
    },
    {
      q: L("Jak usunąć swoje dane?", "How do I delete my data?"),
      a: L(
        "Na stronie Konto jednym przyciskiem: usuwamy konto i wszystkie statystyki. Webhook odinstalujesz jak każdy program.",
        "On the Account page with one button: we delete the account and all stats. You uninstall the webhook like any other program.",
      ),
    },
  ];
  // the FAQ as structured data, so search engines and AI assistants can quote the answers
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqLd) }} />

      <div className="landing-top">
        <section className="landing-hero">
          <h1>{L("Ile wody zużyła Twoja praca z AI?", "How much water did your AI work use?")}</h1>
          <p>
            {L(
              "Każdy prompt to praca serwerów, a serwery chłodzi się wodą. Pokazujemy, ile wody, czasu i pieniędzy kosztuje Twoja codzienna praca z asystentem AI. Bez wysyłania treści Twoich promptów.",
              "Every prompt keeps servers busy, and servers are cooled with water. We show how much water, time and money your daily work with an AI assistant takes. Without sending the text of your prompts.",
            )}
          </p>
          <div className="landing-cta">
            <Link className="btn btn-primary" href="/register">{L("Załóż darmowe konto", "Create a free account")}</Link>
            {(!session || isGuest) && <TryGuestButton lang={lang} isGuest={isGuest} />}
            <a className="btn btn-ghost" href="#jak-to-dziala">{L("Jak to działa", "How it works")}</a>
          </div>
        </section>
        <HeroGlass L={L} />
      </div>
      <LandingSide L={L} />

      {showSea && stats && (
        <section className="landing-sea" aria-labelledby="landing-sea-h">
          <h2 id="landing-sea-h">{L(stats.sea.pl, stats.sea.en)}</h2>
          <p className="muted">
            {L("Wszyscy użytkownicy razem napełniają jedno morze.", "All users fill one sea together.")}
          </p>
          <div className="sea-bar big" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <span style={{ width: `${Math.max(pct, 0.5)}%` }} />
          </div>
          <div className="landing-kpis">
            <div><strong>{fmtWater(stats.totalLitres, lang, "l")}</strong><span>{L("wody", "of water")}</span></div>
            <div><strong>{stats.activeUsers.toLocaleString(loc)}</strong><span>{L("osób z danymi", "people with data")}</span></div>
            <div><strong>{stats.prompts.toLocaleString(loc)}</strong><span>{L("promptów", "prompts")}</span></div>
            <div><strong>{pct.toLocaleString(loc, { maximumFractionDigits: pct < 1 ? 3 : 1 })}%</strong><span>{L("morza", "of the sea")}</span></div>
          </div>
        </section>
      )}

      <h2 className="about-h2" id="jak-to-dziala">{L("Jak to działa", "How it works")}</h2>
      <ol className="about-steps">
        <li><b>{L("Wypróbuj bez konta albo załóż konto", "Try without an account or sign up")}</b><span>{L("Możesz zacząć od razu jako gość (cookie w przeglądarce) albo założyć konto e-mailem, przez Google lub GitHub.", "Start right away as a guest (browser cookie) or sign up with e-mail, Google or GitHub.")}</span></li>
        <li><b>{L("Zainstaluj webhook", "Install the webhook")}</b><span>{L("Windows, macOS albo Linux. Działa z Claude Code, Codeksem i Cursorem. Minuta, bez uprawnień administratora.", "Windows, macOS or Linux. Works with Claude Code, Codex and Cursor. A minute, no admin rights.")}</span></li>
        <li><b>{L("Patrz, jak szklanka się napełnia", "Watch the glass fill up")}</b><span>{L("Raport aktualizuje się sam, a konto możesz założyć później jednym panelem obok wykresów.", "Your report updates itself, and you can create an account later right next to your charts.")}</span></li>
      </ol>

      <h2 className="about-h2">{L("Co dostajesz", "What you get")}</h2>
      <div className="features">
        <article className="feature">
          <div className="feature-head">
            <span className="feature-icon"><svg {...I}><path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z" /></svg></span>
            <h3>{L("Twój ślad wodny", "Your water footprint")}</h3>
          </div>
          <p>{L("Litry, prompty, tokeny, czas i koszt, dzień po dniu, z podziałem na projekty i narzędzia.", "Litres, prompts, tokens, time and cost, day by day, by project and tool.")}</p>
        </article>
        <article className="feature">
          <div className="feature-head">
            <span className="feature-icon"><svg {...I}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /></svg></span>
            <h3>{L("Ranking i wspólne morze", "Ranking and a shared sea")}</h3>
          </div>
          <p>{L("Porównaj się z innymi pod pseudonimem: kto zużył najwięcej, a kto pracuje najoszczędniej.", "Compare yourself with others under a nickname: who used the most, and who works most efficiently.")}</p>
        </article>
        <article className="feature">
          <div className="feature-head">
            <span className="feature-icon"><svg {...I}><circle cx="9" cy="8" r="3.5" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5M15.5 14.6c2.6-.4 4.7 1.4 5.5 4.4" /></svg></span>
            <h3>{L("Grupy ze wspólnym celem", "Groups with a shared goal")}</h3>
          </div>
          <p>{L("Zaproś znajomych albo zespół i napełniajcie razem wannę czy basen. Sami decydujecie, co widzą inni.", "Invite friends or your team and fill a bathtub or a pool together. You decide what others see.")}</p>
        </article>
      </div>

      <section className="landing-split">
        <div>
          <h2 className="about-h2">{L("Prywatność na pierwszym miejscu", "Privacy first")}</h2>
          <ul className="landing-checks">
            <li>{L("Treść promptów zostaje na Twoim komputerze.", "Your prompt text stays on your computer.")}</li>
            <li>{L("Na serwer trafiają tylko liczby.", "Only numbers reach the server.")}</li>
            <li>{L("W rankingu jesteś tylko, jeśli chcesz, i tylko pod pseudonimem.", "You are in the ranking only if you want, and only under a nickname.")}</li>
          </ul>
          <Link href="/privacy">{L("Polityka prywatności", "Privacy policy")}</Link>
        </div>
        <div>
          <h2 className="about-h2">{L("Skąd te liczby?", "Where do the numbers come from?")}</h2>
          <p className="muted">
            {L(
              "Liczymy wodę z liczby tokenów, jednym przelicznikiem dla wszystkich, opartym na publicznej analizie cyklu życia modelu AI. To szacunek i mówimy to wprost.",
              "We compute water from token counts with one conversion for everybody, based on a public life-cycle assessment of an AI model. It is an estimate, and we say so plainly.",
            )}
          </p>
          <Link href="/methodology">{L("Jak liczymy wodę", "How we estimate water")}</Link>
        </div>
      </section>

      <section className="landing-team" id="o-nas" aria-labelledby="o-nas-h">
        <h2 className="about-h2" id="o-nas-h">{L("Kim jesteśmy", "Who we are")}</h2>
        {/* TODO(autorzy): szkic do poprawienia: kim jesteście, skąd pomysł, co chcecie osiągnąć */}
        <p>
          {L(
            "Jesteśmy dwójką programistów, którzy na co dzień pracują z asystentami AI. Zaciekawiło nas, ile naprawdę „kosztuje” taka praca. Nie w pieniądzach, ale w wodzie i energii. Zbudowaliśmy narzędzie, którego sami potrzebowaliśmy: żeby zobaczyć liczby i świadomie decydować, jak korzystamy z AI.",
            "We are two developers who work with AI assistants every day. We wondered what this work really \"costs\": not in money, but in water and energy. So we built the tool we wanted for ourselves: to see the numbers and make conscious choices about how we use AI.",
          )}
        </p>
        <p className="muted">
          {L(
            "Projekt jest niekomercyjny. Nie sprzedajemy danych i nie pokazujemy reklam.",
            "The project is non-commercial. We do not sell data and show no ads.",
          )}
        </p>
        <p className="landing-support">
          <Link className="btn btn-ghost btn-donate" href="/support">
            <HeartIcon />
            {L("Wesprzyj nas", "Support us")}
          </Link>
          <span className="muted">{L("Utrzymujemy serwis z dobrowolnych wpłat.", "The site runs on voluntary donations.")}</span>
        </p>
        <ul className="landing-people">
          {TEAM.map(t => (
            <li key={t.name}>
              <span className="landing-avatar" aria-hidden="true">{t.name.split(" ").map(w => w[0]).join("")}</span>
              <div>
                <b>{t.name}</b>
                <a href={t.url} target="_blank" rel="noopener noreferrer">{t.site}</a>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-faq" aria-labelledby="faq-h">
        <h2 className="about-h2" id="faq-h">{L("Częste pytania", "FAQ")}</h2>
        {faq.map(f => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>

      <section className="landing-final">
        <h2>{L("Sprawdź, ile wody zużywa Twoje AI", "See how much water your AI uses")}</h2>
        <div className="landing-cta">
          <Link className="btn btn-primary" href="/register">{L("Załóż darmowe konto", "Create a free account")}</Link>
          {(!session || isGuest) && <TryGuestButton lang={lang} isGuest={isGuest} />}
          <Link className="btn btn-ghost" href="/login">{L("Mam już konto", "I have an account")}</Link>
        </div>
      </section>
    </PublicShell>
  );
}
