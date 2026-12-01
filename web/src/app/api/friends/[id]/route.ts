import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { removeFriendship } from "@/lib/friends";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Nieprawidłowe id." }, { status: 400 });
  }

  const ok = await removeFriendship(session.user.id, id);
  if (!ok) return NextResponse.json({ error: "Nie znaleziono relacji." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
