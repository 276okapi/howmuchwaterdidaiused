// POST /api/agent/pair {device?} - the desktop app asks for a pairing code (no sign-in needed).
// Returns { id, code, secret, url, expiresIn }: the app shows the code, opens url in the browser
// and polls GET /api/agent/pair/<id> with header "x-pair-secret: <secret>".
import { NextResponse } from "next/server";
import { createPair, PAIR_TTL_MIN } from "@/lib/agent-pair";
import { publicUrl } from "@/lib/agent";

export const dynamic = "force-dynamic";

// a simple per-address limit, so nobody fills the table (enough for one server process)
const recent = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const list = (recent.get(ip) ?? []).filter(t => now - t < 3600_000);
  list.push(now);
  recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 30;
}

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (tooMany(ip)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  let device: string | null = null;
  try {
    const body = await req.json();
    if (typeof body?.device === "string") device = body.device.replace(/[\u0000-\u001f]/g, "").trim() || null;
  } catch {
    /* no body */
  }
  const p = await createPair(device);
  const server = publicUrl(req);
  return NextResponse.json({
    ...p,
    server,
    url: `${server}/agent/connect?code=${encodeURIComponent(p.code)}`,
    expiresIn: PAIR_TTL_MIN * 60,
  });
}
