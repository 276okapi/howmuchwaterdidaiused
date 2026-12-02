"use client";
// The report (report-template.html) keeps its own styles and scripts, so it runs in a frame.
// The address of the page and the view inside the frame follow each other:
//   /dashboard <-> #pulpit, /days <-> #dzien[/YYYY-MM-DD], /prompts <-> #prompty
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { nextIframeHash, normalizeReportPath, reportFrameSrc, viewOfReportHash } from "@/lib/report-frame.mjs";

export default function ReportFrame({ title }: { title: string }) {
  const path = normalizeReportPath(usePathname());
  const pathRef = useRef(path);
  pathRef.current = path;
  const ref = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  // first address only; later changes go through the hash, without reloading the frame
  const src = useRef(reportFrameSrc(path));

  const syncHash = useCallback(() => {
    const win = ref.current?.contentWindow;
    if (!win || !readyRef.current) return;
    try {
      const next = nextIframeHash(win.location.pathname, win.location.hash, pathRef.current);
      if (next) win.location.hash = next;
    } catch {
      /* frame not loaded yet or transient navigation */
    }
  }, []);

  // menu click -> show that view in the frame (keep the chosen day when already on /days)
  useEffect(() => {
    syncHash();
  }, [path, syncHash]);

  // view changed inside the report (e.g. a day picked on the calendar) -> update address and menu
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || typeof e.data?.cwHash !== "string") return;
      if (!readyRef.current) return;
      const nextPath = viewOfReportHash(e.data.cwHash);
      if (nextPath !== normalizeReportPath(window.location.pathname)) {
        window.history.replaceState(null, "", nextPath);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const onLoad = () => {
    const win = ref.current?.contentWindow;
    try {
      if (!win || !win.location.pathname.startsWith("/report/view")) return;
    } catch {
      return;
    }
    readyRef.current = true;
    syncHash();
  };

  return <iframe ref={ref} className="app-frame" src={src.current} title={title} onLoad={onLoad} />;
}
