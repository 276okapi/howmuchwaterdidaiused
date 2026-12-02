import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getSession } from "@/lib/auth";
import { getGroupDetail } from "@/lib/groups";
import { getL } from "@/lib/lang";
import { waterLevels } from "@/lib/water";
import { NO_INDEX } from "@/lib/seo";
import type { WaterLevelInput } from "../../friends/VesselMini";
import GroupDetailClient from "./GroupDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { L } = await getL();
  return { title: L("Grupa", "Group"), robots: NO_INDEX };
}

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const session = await getSession();
  const { lang } = await getL();
  const [detail, levels] = await Promise.all([
    session ? getGroupDetail(session.user.id, id).catch(() => null) : Promise.resolve(null),
    waterLevels().catch(() => null),
  ]);
  if (session && !detail) notFound();

  return (
    <AppShell path={`/groups/${id}`} wide>
      {detail && (
        <GroupDetailClient lang={lang} initial={detail} levels={(levels as WaterLevelInput[] | null) ?? null} />
      )}
    </AppShell>
  );
}
