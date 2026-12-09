import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { getGroupsOverview, type GroupsOverview } from "@/lib/groups";
import { getL } from "@/lib/lang";
import { waterLevels } from "@/lib/water";
import { NO_INDEX } from "@/lib/seo";
import type { WaterLevelInput } from "../friends/VesselMini";
import GroupsClient from "./GroupsClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Grupy", "Groups"), robots: NO_INDEX };
}

export default async function GroupsPage() {
  const session = await getSession();
  const { lang } = await getL();
  const empty: GroupsOverview = { groups: [], incoming: [] };
  const [initial, levels] = await Promise.all([
    session ? getGroupsOverview(session.user.id).catch(() => empty) : Promise.resolve(empty),
    waterLevels().catch(() => null),
  ]);

  return (
    <AppShell path="/groups" wide>
      <GroupsClient lang={lang} initial={initial} levels={(levels as WaterLevelInput[] | null) ?? null} />
    </AppShell>
  );
}
