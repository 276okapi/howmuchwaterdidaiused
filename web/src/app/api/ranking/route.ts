// GET  /api/ranking?period=week|month|all&metric=efficiency|litres - the shared sea and the ranking (signed-in users only).
// POST /api/ranking { optIn, nickname }     - show me in the ranking under a nickname, or stop.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getLeaderboard, isMetric, isPeriod, saveRankingSettings } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const p = q.get("period");
  const m = q.get("metric");
  const data = await getLeaderboard(session.user.id, isPeriod(p) ? p : "week", isMetric(m) ? m : "efficiency");
  return NextResponse.json(data, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.BETTER_AUTH_URL) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const b = (await req.json().catch(() => null)) as { optIn?: unknown; nickname?: unknown } | null;
  if (!b || typeof b.optIn !== "boolean") return NextResponse.json({ error: "invalid" }, { status: 400 });
  const res = await saveRankingSettings(session.user.id, b.optIn, b.nickname);
  if (!res.ok) return NextResponse.json({ error: res.pl, errorEn: res.en }, { status: 400 });
  return NextResponse.json({ ok: true, ...res.settings });
}
