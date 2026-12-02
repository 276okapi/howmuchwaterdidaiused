import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { respondToGroupInvite } from "@/lib/groups";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown } | null;
  const id = Number(body?.id);
  const action = body?.action;
  if (!Number.isInteger(id) || id <= 0 || (action !== "accept" && action !== "decline")) {
    return NextResponse.json({ error: "Nieprawidłowe dane." }, { status: 400 });
  }
  const ok = await respondToGroupInvite(session.user.id, id, action);
  if (!ok) return NextResponse.json({ error: "Zaproszenie nie istnieje." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
