import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isValidEmail, normalizeEmail } from "@/lib/friends";
import { searchUserForGroup } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const email = normalizeEmail(new URL(req.url).searchParams.get("email") || "");
  if (!isValidEmail(email)) return NextResponse.json({ error: "Podaj poprawny adres e-mail." }, { status: 400 });

  const result = await searchUserForGroup(session.user.id, Number((await params).id), email);
  if ("ok" in result) return NextResponse.json({ error: result.error }, { status: 403 });
  return NextResponse.json(result, { headers: { "cache-control": "private, no-store" } });
}
