import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { getFriendsOverview } from "@/lib/friends";
import { getL } from "@/lib/lang";
import { waterLevels } from "@/lib/water";
import { NO_INDEX } from "@/lib/seo";
import FriendsClient from "./FriendsClient";
import type { WaterLevelInput } from "./VesselMini";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Znajomi", "Friends"), robots: NO_INDEX };
}

export default async function FriendsPage() {
  const session = await getSession();
  const { lang } = await getL();
  const [initial, levels] = await Promise.all([
    session ? getFriendsOverview(session.user.id).catch(() => ({ friends: [], incoming: [], outgoing: [] })) : Promise.resolve({ friends: [], incoming: [], outgoing: [] }),
    waterLevels().catch(() => null),
  ]);

  return (
    <AppShell path="/friends" wide>
      <FriendsClient lang={lang} initial={initial} levels={(levels as WaterLevelInput[] | null) ?? null} />
    </AppShell>
  );
}
