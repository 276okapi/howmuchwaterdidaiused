import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { deleteGroup, getGroupDetail, updateGroupSettings, type GroupSettingsInput } from "@/lib/groups";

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

/** Owner: set / remove the goal ({ goal: { litres, tank?, deadline? } | null }) and member-stats sharing. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return NextResponse.json({ error: "Nieprawidłowe dane." }, { status: 400 });

  const input: GroupSettingsInput = {};
  if (b.goal === null) input.goal = null;
  else if (b.goal && typeof b.goal === "object") {
    const g = b.goal as Record<string, unknown>;
    input.goal = {
      litres: Number(g.litres),
      tank: typeof g.tank === "string" && g.tank ? g.tank : null,
      deadline: typeof g.deadline === "string" && g.deadline ? g.deadline : null,
    };
  }
  if (typeof b.shareMemberStats === "boolean") input.shareMemberStats = b.shareMemberStats;

  const res = await updateGroupSettings(session.user.id, Number((await params).id), input);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.error === "Brak uprawnień." ? 403 : 400 });
  return NextResponse.json({ ok: true });
}
