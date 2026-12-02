// Pure helpers for syncing the parent Next.js route (/dashboard, /days, /prompts)
// with the embedded /report/view iframe hash safely across initial loads and refreshes.
export const REPORT_HASH = {
  "/dashboard": "#pulpit",
  "/days": "#dzien",
  "/prompts": "#prompty",
};

export function normalizeReportPath(pathname) {
  if (!pathname) return "/dashboard";
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return REPORT_HASH[trimmed] ? trimmed : "/dashboard";
}

export function viewOfReportHash(hash) {
  if (/^#dzien(?:\/|$)/.test(hash || "")) return "/days";
  if (hash === "#prompty") return "/prompts";
  return "/dashboard";
}

export function reportFrameSrc(pathname) {
  const norm = normalizeReportPath(pathname);
  return `/report/view${REPORT_HASH[norm] ?? "#pulpit"}`;
}

/**
 * Returns the hash to assign to the iframe once /report/view is loaded, or null if no change
 * is needed or the iframe is still on about:blank (mutating about:blank aborts the pending fetch).
 */
export function nextIframeHash(iframePathname, currentHash, targetPathname) {
  if (!iframePathname || !iframePathname.startsWith("/report/view")) return null;
  const target = normalizeReportPath(targetPathname);
  if (viewOfReportHash(currentHash) === target) return null;
  return REPORT_HASH[target] ?? "#pulpit";
}
