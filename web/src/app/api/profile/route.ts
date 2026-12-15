// POST  /api/profile - saves the "About you" answers (gender, age, occupation, unit) of the signed-in user.
// PATCH /api/profile - changes only the unit water is shown in ({ unit: "l" | "gal" }).
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { saveProfile, saveUnit } from "@/lib/profile";
import { isAge, isGender, isOccupation } from "@/lib/profile-options";
import { isUnit } from "@/lib/units.mjs";

export const dynamic = "force-dynamic";

/** The signed-in user's id, or the response to send instead. */
async function authorize(req: Request): Promise<string | NextResponse> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.BETTER_AUTH_URL) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return session.user.id;
}

export async function POST(req: Request) {
  const userId = await authorize(req);
  if (typeof userId !== "string") return userId;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !isGender(b.gender) || !isOccupation(b.occupation) || !isAge(b.age) || !isUnit(b.unit)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const other = b.occupation === "other" ? String(b.occupationOther ?? "").trim().slice(0, 100) : "";
  if (b.occupation === "other" && !other) return NextResponse.json({ error: "occupationOther" }, { status: 400 });
  await saveProfile(userId, {
    gender: String(b.gender), occupation: String(b.occupation), occupationOther: other || null, age: String(b.age), unit: b.unit,
  });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request) {
  const userId = await authorize(req);
  if (typeof userId !== "string") return userId;
  const b = (await req.json().catch(() => null)) as { unit?: unknown } | null;
  if (!b || !isUnit(b.unit)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!(await saveUnit(userId, b.unit))) return NextResponse.json({ error: "noProfile" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
