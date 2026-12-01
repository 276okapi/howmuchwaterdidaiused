// Shared SEO helpers: canonical base URL, default descriptions, and noindex flag for private routes.
import type { Metadata } from "next";
import { APP_NAME } from "./brand.mjs";
import type { Lang } from "./i18n";

const FALLBACK_URL = "https://howmuchwaterdidaiused.sikorajakub.pl";

/** Canonical origin of the site, derived from BETTER_AUTH_URL with safe fallback. */
export function siteUrl(): URL {
  const raw = (process.env.BETTER_AUTH_URL || "").trim();
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      /* ignore invalid URL in env */
    }
  }
  return new URL(FALLBACK_URL);
}

export const NO_INDEX: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false },
};

export function seoCopy(lang: Lang) {
  if (lang === "en") {
    return {
      defaultTitle: `${APP_NAME} — How much water did your AI work use?`,
      shortDesc:
        "Track how much water, tokens, cost, and active time your daily AI assistant work (Claude Code) uses. Private tracker with reports and friend stats.",
      aboutTitle: "What is inside — AI water & token tracker",
      aboutDesc:
        "See how howmuchwaterdidaiused estimates AI water usage, token costs, and assistant time day by day while keeping your prompt text private on your computer.",
      loginTitle: "Sign in",
      loginDesc:
        "Sign in to howmuchwaterdidaiused to check your AI water footprint, token usage, estimated cost, and compare daily stats with friends.",
      registerTitle: "Create an account",
      registerDesc:
        "Create a free howmuchwaterdidaiused account and connect the lightweight webhook on Windows, macOS, or Linux in one minute.",
      privacyTitle: "Privacy policy",
      privacyDesc:
        "Learn what metrics howmuchwaterdidaiused collects, how prompt text stays private on your computer, and how you can delete your account anytime.",
    };
  }
  return {
    defaultTitle: `${APP_NAME} — Ile wody zużyła Twoja praca z AI?`,
    shortDesc:
      "Sprawdź, ile wody, tokenów, czasu i pieniędzy zużywa Twoja codzienna praca z asystentem AI (Claude Code). Prywatny tracker z raportem dziennym i znajomymi.",
    aboutTitle: "Co znajdziesz w środku — tracker wody i tokenów AI",
    aboutDesc:
      "Zobacz, jak howmuchwaterdidaiused liczy szacunkowe zużycie wody, koszt i czas pracy asystenta AI dzień po dniu — z treścią promptów zostającą na Twoim komputerze.",
    loginTitle: "Logowanie",
    loginDesc:
      "Zaloguj się do howmuchwaterdidaiused, aby sprawdzić swój raport zużycia wody przez AI, tokeny, koszty i porównać wyniki ze znajomymi.",
    registerTitle: "Załóż konto",
    registerDesc:
      "Załóż darmowe konto w howmuchwaterdidaiused i podepnij lekki webhook na Windows, macOS lub Linux w minutę.",
    privacyTitle: "Polityka prywatności",
    privacyDesc:
      "Dowiedz się, jakie metryki zbiera howmuchwaterdidaiused, dlaczego treść promptów zostaje lokalnie i jak w każdej chwili usunąć swoje konto.",
  };
}

export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
