// Public page "Support us": why the project asks for donations, where the money goes and how to give.
// The payment itself happens on an external service (DONATE_URL), never on this site.
import type { Metadata } from "next";
import Link from "next/link";
import PublicShell from "@/components/PublicShell";
import { getL } from "@/lib/lang";
import { APP_NAME } from "@/lib/brand.mjs";
import { localeAlternates, localePath, ogLocale, seoCopy } from "@/lib/seo";
import { donateLink } from "@/lib/donate";
import HeartIcon from "@/components/HeartIcon";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getL();
  const copy = seoCopy(lang);
  return {
    title: copy.supportTitle,
    description: copy.supportDesc,
    alternates: localeAlternates("/support", lang),
    openGraph: { title: `${copy.supportTitle} · ${APP_NAME}`, description: copy.supportDesc, url: localePath("/support", lang), ...ogLocale(lang) },
  };
}

export default async function SupportPage() {
  const { L } = await getL();
  const donate = donateLink();

  return (
    <PublicShell>
      <article className="method support">
        <h1>{L("Wesprzyj nas", "Support us")}</h1>
        <p className="method-lead">
          {L(
            `${APP_NAME} jest darmowy i niekomercyjny. Nie pokazujemy reklam i nie sprzedajemy danych. Utrzymujemy go z dobrowolnych wpłat osób, którym się przydaje.`,
            `${APP_NAME} is free and non-commercial. We show no ads and do not sell data. It is kept running by voluntary donations from people who find it useful.`,
          )}
        </p>

        <div className="support-cta">
          {donate ? (
            <>
              <a className="btn btn-primary btn-donate" href={donate.url} target="_blank" rel="noopener noreferrer">
                <HeartIcon />
                {donate.provider ? L(`Wesprzyj nas przez ${donate.provider}`, `Support us via ${donate.provider}`) : L("Wesprzyj nas", "Support us")}
              </a>
              <p className="muted">
                {L(
                  "Płatność obsługuje zewnętrzny serwis: nie widzimy danych Twojej karty ani konta. Kwotę wybierasz sam.",
                  "The payment is handled by an external service: we never see your card or account details. You choose the amount.",
                )}
              </p>
            </>
          ) : (
            <p className="muted">{L("Możliwość wpłat uruchomimy wkrótce. Dziękujemy, że chcesz pomóc!", "Donations will open soon. Thank you for wanting to help!")}</p>
          )}
        </div>

        {/* TODO(autorzy): sprawdźcie listę kosztów i obietnicę, że wpłaty nie odblokowują funkcji */}
        <h2>{L("Na co idą pieniądze", "Where the money goes")}</h2>
        <ul>
          <li>{L("Serwer i baza danych, które przechowują statystyki i liczą ranking.", "The server and database that keep the stats and compute the ranking.")}</li>
          <li>{L("Domena i poczta, z której wysyłamy kody logowania.", "The domain and the e-mail service that sends sign-in codes.")}</li>
          <li>{L("Czas na rozwój: obsługę kolejnych asystentów AI, poprawki i nowe funkcje.", "Time to keep building: support for more AI assistants, fixes and new features.")}</li>
        </ul>
        <p className="muted">
          {L(
            "Wpłata nie odblokowuje żadnych funkcji: wszystko pozostaje darmowe dla wszystkich.",
            "A donation does not unlock any features: everything stays free for everybody.",
          )}
        </p>

        <h2>{L("Inne sposoby pomocy", "Other ways to help")}</h2>
        <ul>
          <li>{L("Poleć serwis znajomym, którzy pracują z AI.", "Tell friends who work with AI about the site.")}</li>
          <li>
            {L("Udostępnij swoją kartę z rankingu albo załóż grupę ze znajomymi i ustawcie wspólny cel.", "Share your card from the ranking page, or start a group with friends and set a shared goal.")}
          </li>
          <li>{L("Dbaj o to, żeby Twoje AI zużywało mniej wody: ", "Help your AI use less water: ")}<Link href="/methodology">{L("kilka wskazówek", "a few tips")}</Link>.</li>
        </ul>

        <p className="method-cta">
          <Link className="btn btn-ghost" href="/start#o-nas">{L("Kim jesteśmy", "Who we are")}</Link>
          <Link className="btn btn-ghost" href="/">{L("Strona główna", "Home")}</Link>
        </p>
      </article>
    </PublicShell>
  );
}
