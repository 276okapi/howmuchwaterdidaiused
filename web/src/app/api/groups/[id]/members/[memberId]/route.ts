import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { removeGroupMember, setMyHideStats } from "@/lib/groups";

/** Owner kicks a member or cancels a pending invitation (soft delete, logged). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; memberId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, memberId } = await params;
  const ok = await removeGroupMember(session.user.id, Number(id), Number(memberId));
  if (!ok) return NextResponse.json({ error: "Nie znaleziono członka." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** PATCH /api/groups/[id]/members/me { hideStats } - a member hides their own stats from the others. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; memberId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, memberId } = await params;
  if (memberId !== "me") return NextResponse.json({ error: "Możesz zmienić tylko swoje ustawienie." }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { hideStats?: unknown } | null;
  if (typeof b?.hideStats !== "boolean") return NextResponse.json({ error: "Nieprawidłowe dane." }, { status: 400 });
  const ok = await setMyHideStats(session.user.id, Number(id), b.hideStats);
  if (!ok) return NextResponse.json({ error: "Nie znaleziono grupy." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
