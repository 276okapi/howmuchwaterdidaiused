// GET /api/agent/app/<file> - the desktop app for macOS / Linux. Public: there is no key inside,
// the app connects to the account itself (/agent/connect).
import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { desktopDir, desktopDownloadUrl, isDesktopFile } from "@/lib/agent-desktop";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!isDesktopFile(file)) return new NextResponse("Not found", { status: 404 });
  const local = path.join(desktopDir(), file);
  let size = -1;
  try {
    size = statSync(local).size;
  } catch {
    /* not on this server */
  }
  if (size < 0) {
    let url: string | null;
    try {
      url = await desktopDownloadUrl(file);
    } catch (e) {
      console.error("desktop app download:", e);
      return new NextResponse("Serwer plików nie odpowiada, spróbuj za chwilę. / The file server is not responding, try again in a moment.", { status: 502 });
    }
    if (url) {
      const res = NextResponse.redirect(url, 302);
      res.headers.set("cache-control", "no-store"); // signed links expire after a few minutes
      return res;
    }
    return new NextResponse("Ta wersja aplikacji nie jest jeszcze dostępna. / This version of the app is not available yet.", { status: 404 });
  }
  const stream = Readable.toWeb(createReadStream(local)) as ReadableStream;
  return new NextResponse(stream, {
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(size),
      "content-disposition": `attachment; filename="${file}"`,
      "cache-control": "public, max-age=3600",
    },
  });
}
