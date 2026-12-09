// Plain JS (not .ts), so the hosting does not need TypeScript to start the app.
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// cPanel Node.js Selector (CloudLinux) keeps node_modules in ~/nodevenv/... and links it into the app.
// Turbopack only reads files under its root, so the root becomes the folder that holds both.
function rootForLinkedModules() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  try {
    const nm = path.join(here, "node_modules");
    if (!lstatSync(nm).isSymbolicLink()) return undefined;
    const a = here.split(path.sep), b = realpathSync(nm).split(path.sep);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return a.slice(0, i).join(path.sep) || path.sep;
  } catch {
    return undefined;
  }
}
const linkedRoot = rootForLinkedModules();

/** @type {import("next").NextConfig} */
const nextConfig = {
  ...(linkedRoot ? { turbopack: { root: linkedRoot }, outputFileTracingRoot: linkedRoot } : {}),
  // shared hosting limits processes and memory: NEXT_BUILD_CPUS=1 builds with one worker (set by deploy/cpanel.sh)
  ...(Number(process.env.NEXT_BUILD_CPUS) > 0 ? { experimental: { cpus: Number(process.env.NEXT_BUILD_CPUS) } } : {}),
  // the release script on the server skips the type check (HMW_SKIP_TYPECHECK=1): the hosting's memory
  // limit killed next build there, and CI has already run `npm run typecheck` on the same commit
  typescript: { ignoreBuildErrors: process.env.HMW_SKIP_TYPECHECK === "1" },
  // mysql2 is a Node driver: keep it out of the bundle
  serverExternalPackages: ["mysql2"],
  poweredByHeader: false,
  // release id set by deploy/cpanel-release.sh at build time and compiled in; /api/health reports it
  env: { HMW_RELEASE: process.env.HMW_RELEASE ?? "" },
  // old Polish addresses: bookmarks and links in earlier agents and installers keep working
  async redirects() {
    const moved = [
      ["/pulpit", "/dashboard"], ["/dni", "/days"], ["/prompty", "/prompts"], ["/konto", "/account"],
      ["/o-serwisie", "/about"], ["/prywatnosc", "/privacy"], ["/raport", "/dashboard"], ["/raport/widok", "/report/view"],
    ];
    return [
      ...moved.map(([source, destination]) => ({ source, destination, permanent: true })),
      // the old "About the app" page: its community totals now sit under the scene on /bucket
      { source: "/about-app", destination: "/bucket", permanent: false },
    ];
  },
  async rewrites() {
    return [
      { source: "/api/agent/plik/:name", destination: "/api/agent/file/:name" },
      { source: "/api/agent/skrypt", destination: "/api/agent/script" },
    ];
  },
};

export default nextConfig;
