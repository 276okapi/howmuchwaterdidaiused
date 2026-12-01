import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sendFriendInvite } from "@/lib/friends";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null) as { userId?: unknown } | null;
  const targetUserId = typeof body?.userId === "string" ? body.userId.trim() : "";
  if (!targetUserId) {
    return NextResponse.json({ error: "Brak userId." }, { status: 400 });
  }

  const res = await sendFriendInvite(session.user.id, targetUserId);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
