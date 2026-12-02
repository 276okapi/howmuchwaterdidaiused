import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { removeGroupMember } from "@/lib/groups";

/** Owner kicks a member or cancels a pending invitation (soft delete, logged). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; memberId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, memberId } = await params;
  const ok = await removeGroupMember(session.user.id, Number(id), Number(memberId));
  if (!ok) return NextResponse.json({ error: "Nie znaleziono członka." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
