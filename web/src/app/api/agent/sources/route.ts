// GET /api/agent/sources - manifest of core files and on-demand source adapters.
// Used by the orchestrator installer (Windows .exe / future Unix app) so it only downloads
// the adapters the user actually enabled.
import { NextResponse } from "next/server";
import { AGENT_VERSION, SOURCE_ADAPTERS, WINDOWS_FILES } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      version: AGENT_VERSION,
      core: {
        windows: WINDOWS_FILES.map(f => f.name),
      },
      sources: SOURCE_ADAPTERS.map(s => ({
        id: s.id,
        name: s.name,
        ready: s.ready,
        files: {
          windows: [s.windowsFile],
        },
      })),
    },
    { headers: { "cache-control": "no-cache" } },
  );
}
