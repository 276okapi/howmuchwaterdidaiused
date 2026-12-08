// GET /api/health: is the site up, which release is running, does the database answer.
// Used by deploy/cpanel-release.sh after a restart. The release id is compiled into the build (next.config.mjs),
// so it proves that the restarted process runs the new build, not just that the new files are on disk.
// API paths are not behind the hosting's bot check, unlike the HTML pages.
import { NextResponse } from "next/server";
import { getPool } from "@/lib/db.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  let db = false;
  try {
    await getPool().query("SELECT 1");
    db = true;
  } catch {
    /* reported as db: false */
  }
  return NextResponse.json(
    { ok: db, release: process.env.HMW_RELEASE || null, db },
    { status: db ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
