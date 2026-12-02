import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

function readKey(req: Request) {
  const h = req.headers.get("x-api-key");
  if (h) return h.trim();
  const a = req.headers.get("authorization");
  return a?.toLowerCase().startsWith("bearer ") ? a.slice(7).trim() : null;
}

/** Verifies the personal agent API key from x-api-key or Authorization: Bearer. */
export async function authenticateAgentRequest(
  req: Request,
): Promise<{ userId: string } | { response: NextResponse }> {
  const key = readKey(req);
  if (!key) return { response: NextResponse.json({ error: "Brak klucza API" }, { status: 401 }) };

  const v = await auth.api.verifyApiKey({ body: { key } });
  if (!v.valid || !v.key) {
    return { response: NextResponse.json({ error: v.error?.message ?? "Nieprawidłowy klucz API" }, { status: 401 }) };
  }
  return { userId: v.key.referenceId };
}
