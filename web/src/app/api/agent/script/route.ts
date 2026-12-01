// GET /api/agent/script             the one-file agent with the user's agent key, as text (shown on the page)
// GET /api/agent/script?download=1   the same as howmuchwaterdidaiused.ps1 to save
// ...&os=unix                         the macOS / Linux agent (howmuchwaterdidaiused.py) instead
import { getLang } from "@/lib/lang";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getAgentKey } from "@/lib/agent-key";
import { UNIX_AGENT, publicUrl } from "@/lib/agent";
import { ONE_FILE_NAME, buildOneFileAgent, buildPythonAgent } from "@/lib/agent-script";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return new NextResponse("Zaloguj się.", { status: 401 });

  const unix = new URL(req.url).searchParams.get("os") === "unix";
  let script: string;
  try {
    const { key } = await getAgentKey(session.user.id);
    const opts = { server: publicUrl(req), apiKey: key, lang: await getLang() };
    script = unix ? await buildPythonAgent(opts) : await buildOneFileAgent(opts);
  } catch (e) {
    console.error("webhook script:", e);
    const msg = e instanceof Error ? e.message : String(e);
    return new NextResponse(`Nie udało się przygotować kodu webhooka: ${msg}`, { status: 500 });
  }
  const download = new URL(req.url).searchParams.get("download") === "1" || new URL(req.url).searchParams.get("pobierz") === "1";
  return new NextResponse(script, {
    headers: {
      "content-type": `${download ? "application/octet-stream" : "text/plain"}; charset=utf-8`,
      ...(download ? { "content-disposition": `attachment; filename="${unix ? UNIX_AGENT : ONE_FILE_NAME}"` } : {}),
      "cache-control": "private, no-store",
    },
  });
}
