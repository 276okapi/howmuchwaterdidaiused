import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { deleteGroup, getGroupDetail } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = Number((await params).id);
  const tzRaw = new URL(req.url).searchParams.get("tz");
  const tz = tzRaw !== null && tzRaw !== "" ? Number(tzRaw) : undefined;
  const data = await getGroupDetail(session.user.id, id, tz);
  if (!data) return NextResponse.json({ error: "Nie znaleziono grupy." }, { status: 404 });
  return NextResponse.json(data, { headers: { "cache-control": "private, no-store" } });
}

/** Soft delete (owner only). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ok = await deleteGroup(session.user.id, Number((await params).id));
  if (!ok) return NextResponse.json({ error: "Nie znaleziono grupy." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
