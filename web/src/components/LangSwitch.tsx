"use client";
// PL | EN switch: remembers the choice in localStorage + cookie and re-renders the page in that language.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isLang, LANG_COOKIE, LANG_KEY, type Lang } from "@/lib/i18n";
import "./lang-switch.css";

function setLangCookie(l: Lang) {
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
}

function hasLangCookie(): boolean {
  return /(?:^|;\s*)lang=(pl|en)\b/.test(document.cookie);
}

function reloadIframes() {
  document.querySelectorAll("iframe").forEach(f => {
    try { f.contentWindow?.location.reload(); } catch { /* not ours */ }
  });
}

export default function LangSwitch({ lang, className = "" }: { lang: Lang; className?: string }) {
  const router = useRouter();

  useEffect(() => {
    function syncFromStorage() {
      try {
        // an address with ?lang= decides on its own (the proxy already set the cookie): remember it
        if (isLang(new URLSearchParams(location.search).get("lang"))) {
          localStorage.setItem(LANG_KEY, lang);
          return;
        }
        const saved = localStorage.getItem(LANG_KEY);
        if (isLang(saved)) {
          if (!hasLangCookie() || saved !== lang) {
            setLangCookie(saved);
            document.documentElement.lang = saved;
            if (saved !== lang) {
              reloadIframes();
              router.refresh();
            }
          }
        } else if (hasLangCookie()) {
          localStorage.setItem(LANG_KEY, lang);
        }
      } catch {
        /* storage blocked */
      }
    }

    syncFromStorage();
    const onStorage = (e: StorageEvent) => {
      if (e.key === LANG_KEY) syncFromStorage();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [lang, router]);

  function choose(l: Lang) {
    if (l === lang) return;
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* storage blocked: cookie still persists */
    }
    setLangCookie(l);
    document.documentElement.lang = l;
    reloadIframes();
    // ?lang= in the address would keep the old language: drop it, the cookie decides from now on
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.delete("lang");
      router.replace(url.pathname + url.search + url.hash);
    } else {
      router.refresh();
    }
  }

  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={lang === "en" ? "Language" : "Język"}>
      {(["pl", "en"] as const).map(l => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => choose(l)}
          title={l === "pl" ? "Polski" : "English"}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
