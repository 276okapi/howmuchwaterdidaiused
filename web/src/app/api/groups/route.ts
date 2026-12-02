import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createGroup, getGroupsOverview } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const tzRaw = new URL(req.url).searchParams.get("tz");
  const tz = tzRaw !== null && tzRaw !== "" ? Number(tzRaw) : undefined;
  const data = await getGroupsOverview(session.user.id, tz);
  return NextResponse.json(data, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { name?: unknown; description?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name : "";
  const description = typeof body?.description === "string" ? body.description : "";
  const res = await createGroup(session.user.id, name, description);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true, id: res.id });
}
