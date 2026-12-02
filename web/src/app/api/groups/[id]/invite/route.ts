import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { inviteToGroup } from "@/lib/groups";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { userId?: unknown } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  if (!userId) return NextResponse.json({ error: "Brak userId." }, { status: 400 });

  const res = await inviteToGroup(session.user.id, Number((await params).id), userId);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
