import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getFriendsOverview } from "@/lib/friends";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const tzRaw = searchParams.get("tz");
  const tz = tzRaw !== null && tzRaw !== "" ? Number(tzRaw) : undefined;
  const data = await getFriendsOverview(session.user.id, tz);
  return NextResponse.json(data, { headers: { "cache-control": "private, no-store" } });
}
