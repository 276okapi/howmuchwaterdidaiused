// /bucket - the user's water in 3D: a ladder of containers (glass ... Olympic pool) unlocked by the
// water of the whole history, the selected one shown with three.js.
import { getSession } from "@/lib/auth";
import { getTurns } from "@/lib/turns";
import AppShell from "@/components/AppShell";
import WaterLadder from "./WaterLadder";
import CommunityTotals from "./CommunityTotals";
import { getGlobalStats } from "@/lib/global-stats";
import { getUnit } from "@/lib/profile";
import { getL } from "@/lib/lang";
import "./bucket.css";

export const dynamic = "force-dynamic";

export default async function BucketPage() {
  const session = await getSession();
  const [turns, stats, unit] = await Promise.all([
    session ? getTurns(session.user.id) : [], getGlobalStats(), getUnit(session?.user.id),
  ]);
  const { lang, L } = await getL();

  // litres today (server's local day) and over the whole history
  const day = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const todayKey = day(new Date());
  let today = 0, total = 0;
  for (const t of turns) {
    const h2o = Number(t.h2o) || 0;
    total += h2o;
    if (day(new Date(t.s)) === todayKey) today += h2o;
  }

  return (
    <AppShell path="/bucket" wide>
      <header className="page-head">
        <div>
          <h1>{L("Kubełek", "Bucket")}</h1>
          <p className="sub">
            {L(
              "Ile wody to naprawdę jest. Wspinaj się po drabinie zbiorników: od szklanki do basenu olimpijskiego.",
              "What the water really looks like. Climb the ladder of containers: from a glass to an Olympic pool.",
            )}
          </p>
        </div>
      </header>
      <WaterLadder lang={lang} today={today} total={total}>
        <CommunityTotals stats={stats} lang={lang} unit={unit} />
      </WaterLadder>
    </AppShell>
  );
}
