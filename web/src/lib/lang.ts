// Language of the current request: the "lang" cookie (set by the switch / synced with localStorage),
// defaulting to English ("en") for everyone until the user chooses otherwise.
import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, pick, type Lang } from "./i18n";

export async function getLang(): Promise<Lang> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(c) ? c : "en";
}

export async function getL() {
  const lang = await getLang();
  return { lang, L: pick(lang) };
}
