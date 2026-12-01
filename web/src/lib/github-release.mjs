// Release files from a GitHub repository, also a private one: the site asks the GitHub API (with a
// read-only token from .env) for a short-lived signed download link and sends the user there.
// The token never reaches the browser and the files never go through this server.
//
// Token: GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token,
// Resource owner = the repository owner, "Only select repositories" = this repository,
// Repository permissions → Contents: Read-only. Nothing else.

import "server-only"; // uses AGENT_RELEASES_TOKEN: the build fails if a browser component imports this
const API = "https://api.github.com";
const LIST_TTL_MS = 10 * 60 * 1000; // the asset list of a release is cached for 10 minutes

/** @type {Map<string, { at: number, assets: Map<string, string> | null }>} */
const cache = new Map();

function headers(token, accept = "application/vnd.github+json") {
  const h = { accept, "x-github-api-version": "2022-11-28", "user-agent": "howmuchwaterdidaiused-site" };
  if (token) h.authorization = `Bearer ${token}`;
  return h;
}

/** name -> API url of each file in the release with this tag; null when there is no such release. */
async function releaseAssets(repo, tag, token) {
  const key = `${repo}@${tag}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.assets;
  const res = await fetch(`${API}/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`, { headers: headers(token), cache: "no-store" });
  if (res.status === 404) {
    // no release yet (or the token cannot see the repository): remember briefly, so a page full of
    // download buttons does not ask GitHub again for each one
    cache.set(key, { at: Date.now() - LIST_TTL_MS + 60_000, assets: null });
    return null;
  }
  if (!res.ok) throw new Error(`GitHub ${res.status} for release ${tag} of ${repo}`);
  const release = await res.json();
  const assets = new Map(release.assets.map(a => [a.name, a.url]));
  cache.set(key, { at: Date.now(), assets });
  return assets;
}

/**
 * Short-lived download link (valid a few minutes, no login needed) for file `name` in the release `tag`
 * of `repo` ("owner/name"); null when the release or the file does not exist.
 */
export async function releaseDownloadUrl(repo, tag, name, token) {
  const assets = await releaseAssets(repo, tag, token);
  const api = assets?.get(name);
  if (!api) return null;
  // the asset endpoint answers with a redirect to the signed link; do not follow it, hand it on
  const res = await fetch(api, { headers: headers(token, "application/octet-stream"), redirect: "manual", cache: "no-store" });
  const location = res.headers.get("location");
  if (res.status >= 300 && res.status < 400 && location) return location;
  if (res.status === 404) return null;
  throw new Error(`GitHub ${res.status} for ${name} in release ${tag} of ${repo}`);
}
