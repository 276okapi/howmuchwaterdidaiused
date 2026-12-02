// GET /api/ingest/state - returns per-UTC-day digests and last watermark for the authenticated agent.
// Reinstalled agents query this once to skip sending unchanged historical days.
import { NextResponse } from "next/server";
import { authenticateAgentRequest } from "@/lib/agent-auth";
import { getIngestState } from "@/lib/turns";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authRes = await authenticateAgentRequest(req);
  if ("response" in authRes) return authRes.response;

  const state = await getIngestState(authRes.userId);
  return NextResponse.json(state);
}
