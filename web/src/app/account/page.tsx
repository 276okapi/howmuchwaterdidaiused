import type { Metadata } from "next";
import { headers } from "next/headers";
import { auth, getSession } from "@/lib/auth";
import { getAgentKey } from "@/lib/agent-key";
import AppShell from "@/components/AppShell";
import AgentKeyCard from "./AgentKeyCard";
import EmailStatus from "./EmailStatus";
import DeleteAccount from "./DeleteAccount";
import UnitSetting from "./UnitSetting";
import Link from "next/link";
import { getProfile } from "@/lib/profile";
import { getRankingSettings } from "@/lib/leaderboard";
import RankingSettings from "../ranking/RankingSettings";
import { AGES, GENDERS, OCCUPATIONS } from "@/lib/profile-options";
import { getL } from "@/lib/lang";
import { localeOf } from "@/lib/i18n";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Konto", "Account"), robots: NO_INDEX };
}

export default async function AccountPage() {
  const session = await getSession();
  const accounts = session ? await auth.api.listUserAccounts({ headers: await headers() }).catch(() => []) : [];
  const key = session ? await getAgentKey(session.user.id) : null;
  const { lang, L } = await getL();
  const profile = session ? await getProfile(session.user.id) : null;
  const ranking = session ? await getRankingSettings(session.user.id).catch(() => null) : null;
  const label = (list: readonly { id: string; pl: string; en: string }[], id?: string) => {
    const o = list.find(x => x.id === id);
    return o ? L(o.pl, o.en) : "–";
  };
  const PROVIDER: Record<string, string> = { credential: L("E-mail i hasło", "E-mail and password"), google: "Google", github: "GitHub" };

  return (
    <AppShell path="/account">
      <h1>{L("Konto", "Account")}</h1>
      <p className="sub">{L("Twoje dane, sposoby logowania i klucz webhooka.", "Your details, sign-in methods and webhook key.")}</p>
      {session && (
        <section className="card">
          <dl className="facts">
            <dt>{L("Nazwa", "Name")}</dt>
            <dd>{session.user.name || "–"}</dd>
            <dt>E-mail</dt>
            <dd><EmailStatus email={session.user.email} verified={!!session.user.emailVerified} lang={lang} /></dd>
            <dt>{L("Logowanie", "Sign-in")}</dt>
            <dd>{accounts.map(a => PROVIDER[a.providerId] ?? a.providerId).join(", ") || "–"}</dd>
            <dt>{L("Płeć", "Gender")}</dt>
            <dd>{label(GENDERS, profile?.gender)}</dd>
            <dt>{L("Wiek", "Age")}</dt>
            <dd>{label(AGES, profile?.age ?? undefined)}</dd>
            <dt>{L("Zajęcie", "Occupation")}</dt>
            <dd>
              {profile?.occupation === "other" && profile.occupationOther ? profile.occupationOther : label(OCCUPATIONS, profile?.occupation)}
            </dd>
            <dt>{L("Jednostka wody", "Water unit")}</dt>
            <dd><UnitSetting lang={lang} unit={profile?.unit ?? "l"} /></dd>
            <dt>{L("Konto od", "Member since")}</dt>
            <dd>{new Date(session.user.createdAt).toLocaleDateString(localeOf(lang), { dateStyle: "long" })}</dd>
          </dl>
          <p className="muted" style={{ marginBottom: 0 }}>
            <Link className="link-btn" href="/welcome?next=%2Faccount">{L("Zmień płeć, wiek lub zajęcie", "Change gender, age or occupation")}</Link>
          </p>
        </section>
      )}
      {ranking && (
        <section className="card">
          <h2>{L("Ranking", "Ranking")}</h2>
          <RankingSettings lang={lang} optIn={ranking.optIn} nickname={ranking.nickname} />
          <p className="muted" style={{ marginBottom: 0 }}>
            <Link className="link-btn" href="/ranking">{L("Zobacz ranking", "See the ranking")}</Link>
          </p>
        </section>
      )}
      {key && (
        <section className="card">
          <h2>{L("Klucz webhooka", "Webhook key")}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            {L(
              "Ten klucz łączy webhook z Twoim kontem. Jest już wpisany w instalator i w kod webhooka, które pobierasz w zakładce Webhook. Jeśli ktoś mógł go poznać, wygeneruj nowy.",
              "This key links the webhook to your account. It is already built into the installer and the webhook code you download on the Webhook page. If someone may have seen it, generate a new one.",
            )}
          </p>
          <AgentKeyCard
            lang={lang}
            start={key.start}
            createdAt={new Date(key.createdAt).toISOString()}
            lastRequest={key.lastRequest ? new Date(key.lastRequest).toISOString() : null}
          />
        </section>
      )}
      {session && (
        <section className="card danger-zone">
          <h2>{L("Usuń konto", "Delete account")}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            {L(
              "Usuniemy konto, wszystkie statystyki promptów, klucz webhooka i sesje. Tego nie da się cofnąć. Webhook na Twoich komputerach przestanie wysyłać dane; odinstaluj go z menu Start.",
              "We delete your account, all prompt stats, the webhook key and sessions. This cannot be undone. The webhook on your computers stops sending data; uninstall it from the Start menu.",
            )}
          </p>
          <DeleteAccount email={session.user.email} hasPassword={accounts.some(a => a.providerId === "credential")} lang={lang} />
        </section>
      )}
    </AppShell>
  );
}
