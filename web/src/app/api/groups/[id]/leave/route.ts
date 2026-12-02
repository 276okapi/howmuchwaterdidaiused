import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { leaveGroup } from "@/lib/groups";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ok = await leaveGroup(session.user.id, Number((await params).id));
  if (!ok) return NextResponse.json({ error: "Nie można opuścić grupy." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
