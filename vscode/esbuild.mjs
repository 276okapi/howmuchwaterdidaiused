// Three bundles:
//   out/extension.js  - the extension (Node, CommonJS; `vscode` is provided by the editor)
//   out/cli.js        - the same counting from the command line (scripts/check-parity.mjs uses it)
//   out/webview.js    - the ladder panel (browser): WaterLadder + VesselScene from ../web/src/app/bucket
// Files from ../web would resolve react/three from web/node_modules; the aliases below point them
// to this folder, so the panel has exactly one React (two copies break hooks).
import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const watch = process.argv.includes("--watch");
const production = process.argv.includes("--production");
const nm = p => path.join(here, "node_modules", p);

const common = {
  bundle: true,
  minify: production,
  sourcemap: production ? false : "linked",
  logLevel: "info",
  // "use client" at the top of the ladder files: meaningless outside Next.js
  logOverride: { "module-level-directive": "silent" },
};

const configs = [
  { ...common, entryPoints: { extension: "src/extension.ts" }, outdir: "out", platform: "node", format: "cjs", target: "node20", external: ["vscode"] },
  { ...common, entryPoints: { cli: "src/cli.ts" }, outdir: "out", platform: "node", format: "cjs", target: "node20" },
  {
    ...common,
    entryPoints: { webview: "webview/main.tsx" },
    outdir: "out",
    platform: "browser",
    format: "iife",
    target: "chrome120",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
    alias: {
      "@": path.resolve(here, "../web/src"),
      react: nm("react"),
      "react-dom": nm("react-dom"),
      three: nm("three"),
    },
  },
];

if (watch) {
  for (const c of configs) await (await esbuild.context(c)).watch();
} else {
  await Promise.all(configs.map(c => esbuild.build(c)));
}
