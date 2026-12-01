import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { findUserByExactEmail, isValidEmail, normalizeEmail } from "@/lib/friends";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const email = normalizeEmail(searchParams.get("email") || "");
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Podaj poprawny adres e-mail." }, { status: 400 });
  }

  const result = await findUserByExactEmail(session.user.id, email);
  return NextResponse.json(result, { headers: { "cache-control": "private, no-store" } });
}
