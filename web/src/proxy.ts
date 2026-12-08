// Language from the address: /about?lang=pl shows the page in Polish (and remembers the choice in the
// "lang" cookie), so each language has its own URL for search engines and shared links (hreflang, see
// localeAlternates in lib/seo.ts). Without the parameter the cookie decides, as before (lib/lang.ts).
import { NextResponse, type NextRequest } from "next/server";
import { LANG_COOKIE, LANG_HEADER, isLang } from "@/lib/i18n";

export function proxy(request: NextRequest) {
  const lang = request.nextUrl.searchParams.get("lang");
  if (!isLang(lang)) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  const res = NextResponse.next({ request: { headers } });
  if (request.cookies.get(LANG_COOKIE)?.value !== lang) {
    res.cookies.set(LANG_COOKIE, lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
  }
  return res;
}

export const config = {
  // pages only: not the API, Next's own files or static assets
  matcher: ["/((?!api/|_next/|favicon|icon|.*\\.[a-z0-9]+$).*)"],
};
