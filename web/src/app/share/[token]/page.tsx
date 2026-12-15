// Public share page: the card's numbers as text + a way in for the visitor. The og:image comes from
// opengraph-image.tsx next to this file.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicShell from "@/components/PublicShell";
import { getL } from "@/lib/lang";
import { APP_NAME } from "@/lib/brand.mjs";
import { compareToTank, getShareCard, SHARE_DAYS } from "@/lib/share";
import { waterLevels } from "@/lib/water";
import { fmtWater } from "@/lib/units.mjs";

export const dynamic = "force-dynamic";

async function load(token: string) {
  const card = await getShareCard(token).catch(() => null);
  if (!card) return null;
  const cmp = compareToTank(card.litres, await waterLevels().catch(() => null));
  return { card, cmp };
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const data = await load((await params).token);
  if (!data) return { title: APP_NAME, robots: { index: false } };
  const { card } = data;
  const who = card.nickname ?? (card.lang === "en" ? "Someone" : "Ktoś");
  const title = card.lang === "en"
    ? `${who}: my AI used ${fmtWater(card.litres, "en", card.unit)} of water in ${SHARE_DAYS} days`
    : `${who}: moje AI zużyło ${fmtWater(card.litres, "pl", card.unit)} wody w ${SHARE_DAYS} dni`;
  return { title: { absolute: title }, robots: { index: false }, openGraph: { title }, twitter: { card: "summary_large_image", title } };
}

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await load(token);
  if (!data) notFound();
  const { card, cmp } = data;
  const { L } = await getL();
  const who = card.nickname ?? L("Ktoś", "Someone");

  return (
    <PublicShell>
      <section className="share-page">
        <img className="share-img" src={`/share/${token}/opengraph-image`} alt="" width={1200} height={630} />
        <h1>
          {L(`${who}: moje AI zużyło ${fmtWater(card.litres, "pl", card.unit)} wody w ${SHARE_DAYS} dni`, `${who}: my AI used ${fmtWater(card.litres, "en", card.unit)} of water in ${SHARE_DAYS} days`)}
        </h1>
        {cmp && (
          <p className="muted">
            {L(`To tyle, co ${cmp.count.toLocaleString("pl-PL")} × ${cmp.tank.pl.toLowerCase()} (${fmtWater(cmp.tank.litres, "pl", card.unit)}).`, `That is ${cmp.count.toLocaleString("en-US")} × ${cmp.tank.en.toLowerCase()} (${fmtWater(cmp.tank.litres, "en", card.unit)}).`)}
          </p>
        )}
        <div className="landing-cta">
          <Link className="btn btn-primary" href="/register">{L("Sprawdź swoje", "Check yours")}</Link>
          <Link className="btn btn-ghost" href="/start">{L("Co to jest?", "What is this?")}</Link>
        </div>
      </section>
    </PublicShell>
  );
}
