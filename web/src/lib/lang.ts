// Language of the current request: ?lang=pl|en in the address (passed on by src/proxy.ts as a header),
// otherwise the "lang" cookie (set by the switch / synced with localStorage), otherwise English.
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, LANG_HEADER, isLang, pick, type Lang } from "./i18n";

export async function getLang(): Promise<Lang> {
  const h = (await headers()).get(LANG_HEADER);
  if (isLang(h)) return h;
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(c) ? c : "en";
}

export async function getL() {
  const lang = await getLang();
  return { lang, L: pick(lang) };
}
