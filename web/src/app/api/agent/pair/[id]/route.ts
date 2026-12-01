// GET /api/agent/pair/<id>, header x-pair-secret - the desktop app checks whether the code was confirmed.
// { status: "pending" | "approved" | "expired" | "unknown", apiKey? }; the key comes once.
import { NextResponse } from "next/server";
import { pollPair } from "@/lib/agent-pair";
import { publicUrl } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const secret = req.headers.get("x-pair-secret") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{64}$/.test(secret)) {
    return NextResponse.json({ status: "unknown" }, { status: 404 });
  }
  const r = await pollPair(id, secret);
  const body = r.status === "approved" ? { ...r, server: publicUrl(req) } : r;
  return NextResponse.json(body, {
    status: r.status === "unknown" ? 404 : 200,
    headers: { "cache-control": "no-store" },
  });
}
