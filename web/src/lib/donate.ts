// "Support us": where voluntary donations go. The link to the donation service comes from the
// environment (DONATE_URL, optional DONATE_PROVIDER), so it can be set or changed without a release.
// Without DONATE_URL the support page still explains the project, but shows no payment button.

export type DonateLink = { url: string; provider: string | null };

/** The donation link, or null when none is configured (or it is not an https:// address). */
export function donateLink(): DonateLink | null {
  const raw = (process.env.DONATE_URL ?? "").trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const provider = (process.env.DONATE_PROVIDER ?? "").trim().slice(0, 40) || null;
  return { url: url.toString(), provider };
}
