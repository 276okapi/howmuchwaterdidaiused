// Shared SEO helpers: canonical base URL, default descriptions, and noindex flag for private routes.
import type { Metadata } from "next";
import { APP_NAME } from "./brand.mjs";
import type { Lang } from "./i18n";

const FALLBACK_URL = "https://howmuchwaterdidaiused.com";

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

/**
 * Canonical URL and language versions of a public page. English is the default (no parameter, also
 * x-default), Polish has ?lang=pl (src/proxy.ts), so search engines index both and link them (hreflang).
 */
export function localeAlternates(path: string, lang: Lang): NonNullable<Metadata["alternates"]> {
  const pl = `${path}${path.includes("?") ? "&" : "?"}lang=pl`;
  return {
    canonical: lang === "pl" ? pl : path,
    languages: { en: path, pl, "x-default": path },
  };
}

/** Open Graph locale fields for the page language. */
export function ogLocale(lang: Lang) {
  return lang === "en" ? { locale: "en_US", alternateLocale: ["pl_PL"] } : { locale: "pl_PL", alternateLocale: ["en_US"] };
}

/** The address of a public page in the given language (for Open Graph and structured data). */
export function localePath(path: string, lang: Lang) {
  return lang === "pl" ? `${path}${path.includes("?") ? "&" : "?"}lang=pl` : path;
}

export function seoKeywords(lang: Lang): string[] {
  return lang === "en"
    ? [
        "AI water footprint",
        "AI water usage",
        "how much water does AI use",
        "water per prompt",
        "LLM water consumption",
        "Claude Code usage tracker",
        "Codex CLI usage",
        "Cursor usage stats",
        "AI token cost tracker",
        "sustainable AI",
        "howmuchwaterdidaiused",
      ]
    : [
        "ile wody zużywa AI",
        "zużycie wody AI",
        "ślad wodny AI",
        "woda na prompt",
        "statystyki Claude Code",
        "koszt tokenów AI",
        "statystyki promptów AI",
        "zrównoważone AI",
        "howmuchwaterdidaiused",
      ];
}

export function seoCopy(lang: Lang) {
  if (lang === "en") {
    return {
      defaultTitle: `${APP_NAME} — How much water did your AI work use?`,
      shortDesc:
        "Free AI water footprint tracker for Claude Code, Codex and Cursor: see the estimated water, tokens, cost and time behind your prompts, day by day. Prompt text stays on your computer.",
      startTitle: "About the project — AI water footprint tracker",
      startDesc:
        "How much water does your work with AI coding assistants use? howmuchwaterdidaiused turns token counts from Claude Code, Codex and Cursor into litres of water, cost and time. Free, private, non-commercial.",
      aboutTitle: "What is inside — AI water & token tracker",
      aboutDesc:
        "A day-by-day report of AI water use, tokens, cost and assistant time, friends, groups with shared goals and a ranking under a nickname, while your prompt text stays private on your computer.",
      loginTitle: "Sign in",
      loginDesc:
        "Sign in to howmuchwaterdidaiused to check your AI water footprint, token usage, estimated cost, and compare daily stats with friends.",
      registerTitle: "Create an account",
      registerDesc:
        "Create a free howmuchwaterdidaiused account and connect the lightweight webhook on Windows, macOS, or Linux in one minute.",
      privacyTitle: "Privacy policy",
      privacyDesc:
        "Learn what metrics howmuchwaterdidaiused collects, how prompt text stays private on your computer, and how you can delete your account anytime.",
      supportTitle: "Support us",
      supportDesc:
        "howmuchwaterdidaiused is free, non-commercial and ad-free. A voluntary donation helps us pay for the server and keep improving it.",
      methodTitle: "How we estimate water use",
      methodDesc:
        "The water conversion behind howmuchwaterdidaiused: litres per million tokens, the source we rely on, how uncertain it is, and how the ranking stays fair.",
    };
  }
  return {
    defaultTitle: `${APP_NAME} — Ile wody zużyła Twoja praca z AI?`,
    shortDesc:
      "Darmowy tracker śladu wodnego AI dla Claude Code, Codex i Cursora: szacunkowa woda, tokeny, koszt i czas Twoich promptów dzień po dniu. Treść promptów zostaje na Twoim komputerze.",
    startTitle: "O projekcie — tracker śladu wodnego AI",
    startDesc:
      "Ile wody zużywa Twoja praca z asystentami AI? howmuchwaterdidaiused zamienia liczbę tokenów z Claude Code, Codex i Cursora na litry wody, koszt i czas. Darmowy, prywatny, niekomercyjny.",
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
    supportTitle: "Wesprzyj nas",
    supportDesc:
      "howmuchwaterdidaiused jest darmowy, niekomercyjny i bez reklam. Dobrowolna wpłata pomaga nam opłacić serwer i dalej rozwijać projekt.",
    methodTitle: "Jak liczymy wodę",
    methodDesc:
      "Przelicznik stojący za howmuchwaterdidaiused: litry na milion tokenów, źródło, na którym się opieramy, jak duża jest niepewność i jak dbamy o uczciwy ranking.",
  };
}

export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
