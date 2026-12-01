// POST /api/agent/pair/approve {code} - the signed-in user confirms a code from the desktop app.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { approvePair, normalizeCode } from "@/lib/agent-pair";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // only from this site's own page
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.BETTER_AUTH_URL) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  let code: string | null = null;
  try {
    code = normalizeCode((await req.json())?.code);
  } catch {
    /* bad body */
  }
  if (!code) return NextResponse.json({ error: "bad-code" }, { status: 400 });
  const ok = await approvePair(code, session.user.id);
  return NextResponse.json(ok ? { ok: true } : { error: "invalid" }, { status: ok ? 200 : 400 });
}
