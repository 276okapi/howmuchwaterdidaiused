// GET /api/agent/status - for the empty dashboard: has the webhook called in yet, and is there data?
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getLastAgentPing, hasTurns } from "@/lib/turns";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const [ping, data] = await Promise.all([
    getLastAgentPing(session.user.id).catch(() => null),
    hasTurns(session.user.id),
  ]);
  return NextResponse.json({ pinged: !!ping, hasData: data }, { headers: { "cache-control": "private, no-store" } });
}
