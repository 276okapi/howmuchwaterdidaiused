// POST /api/profile - saves the "About you" answers (gender, occupation) of the signed-in user.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { saveProfile } from "@/lib/profile";
import { isGender, isOccupation } from "@/lib/profile-options";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.BETTER_AUTH_URL) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const b = (await req.json().catch(() => null)) as { gender?: unknown; occupation?: unknown; occupationOther?: unknown } | null;
  if (!b || !isGender(b.gender) || !isOccupation(b.occupation)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const other = b.occupation === "other" ? String(b.occupationOther ?? "").trim().slice(0, 100) : "";
  if (b.occupation === "other" && !other) return NextResponse.json({ error: "occupationOther" }, { status: 400 });
  await saveProfile(session.user.id, { gender: String(b.gender), occupation: String(b.occupation), occupationOther: other || null });
  return NextResponse.json({ ok: true });
}
