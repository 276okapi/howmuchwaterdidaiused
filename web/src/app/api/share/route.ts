// POST   /api/share - turn the public share card on; returns its URL.
// DELETE /api/share - turn it off (the old link stops working).
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import { disableShare, enableShare } from "@/lib/share";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin || origin === process.env.BETTER_AUTH_URL;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const token = await enableShare(session.user.id, await getLang());
  return NextResponse.json({ token, url: `${siteUrl().origin}/share/${token}` });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await disableShare(session.user.id);
  return NextResponse.json({ ok: true });
}
