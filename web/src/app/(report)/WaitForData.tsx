"use client";
// Empty dashboard: checks every 20 s whether the webhook has called in or sent data, and reloads the
// page when the first data arrive. Pauses while the tab is hidden and gives up after 30 minutes.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { pick, type Lang } from "@/lib/i18n";

const EVERY_MS = 20_000;
const GIVE_UP_MS = 30 * 60_000;

export default function WaitForData({ lang, pinged: initialPinged }: { lang: Lang; pinged: boolean }) {
  const L = pick(lang);
  const router = useRouter();
  const [pinged, setPinged] = useState(initialPinged);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    async function tick() {
      if (cancelled) return;
      if (Date.now() - started > GIVE_UP_MS) {
        setStopped(true);
        return;
      }
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/agent/status", { cache: "no-store" });
          if (res.ok) {
            const s = (await res.json()) as { pinged: boolean; hasData: boolean };
            setPinged(s.pinged);
            if (s.hasData) {
              router.refresh();
              return;
            }
          }
        } catch {
          // offline for a moment: try again next time
        }
      }
      timer = setTimeout(tick, EVERY_MS);
    }
    timer = setTimeout(tick, EVERY_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [router]);

  return (
    <p className={pinged ? "wait-data ok" : "wait-data"} role="status" aria-live="polite">
      {pinged
        ? L("Webhook połączony ✓ Czekamy na pierwszy prompt…", "Webhook connected ✓ Waiting for your first prompt…")
        : stopped
          ? L("Nadal brak sygnału z webhooka. Odśwież stronę po instalacji.", "Still no signal from the webhook. Refresh the page after installing.")
          : L("Czekamy na sygnał z webhooka… Strona odświeży się sama.", "Waiting for the webhook… This page refreshes by itself.")}
    </p>
  );
}
