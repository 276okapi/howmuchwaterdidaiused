// node --test tests/   (after npm run prepare-agent)
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const agent = require("../lib/agent");

const bundled = path.join(__dirname, "..", "agent");
const src = fs.readFileSync(path.join(bundled, agent.AGENT), "utf8");
const files = Object.fromEntries(["reguly.json", "woda.json", "ceny.json"].map(n => [n, fs.readFileSync(path.join(bundled, n), "utf8")]));

test("dataDir matches the Python agent", () => {
  assert.equal(agent.dataDir("darwin", {}, "/Users/a"), "/Users/a/Library/Application Support/howmuchwaterdidaiused");
  assert.equal(agent.dataDir("linux", {}, "/home/a"), "/home/a/.local/share/howmuchwaterdidaiused");
  assert.equal(agent.dataDir("linux", { XDG_DATA_HOME: "/x" }, "/home/a"), "/x/howmuchwaterdidaiused");
});

test("buildAgent writes the config in and Python reads it back", () => {
  const cfg = { server: "https://example.test", apiKey: "cw_ab\"c'\\d", lang: "en", sources: ["claude-code"], interval: "6h", shareText: true, shareProjects: false };
  const out = agent.buildAgent(src, cfg, files);
  assert.doesNotMatch(out, /^AGENT_CONFIG = None/m);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hm-"));
  const f = path.join(dir, "a.py");
  fs.writeFileSync(f, out);
  const got = execFileSync("python3", ["-c", `import runpy,json; g=runpy.run_path(${JSON.stringify(f)}, run_name="x"); print(json.dumps([g["AGENT_CONFIG"], sorted(g["AGENT_FILES"])]))`]).toString();
  const [c, names] = JSON.parse(got);
  assert.deepEqual(c, cfg);
  assert.deepEqual(names, ["ceny.json", "reguly.json", "woda.json"]);
  const status = execFileSync("python3", [f, "--status"], { env: { ...process.env, HOME: dir, XDG_DATA_HOME: path.join(dir, "data") } }).toString();
  assert.match(status, /Site: https:\/\/example\.test/);
  assert.match(status, /Interval: 6h/);
});

test("buildAgent refuses a file that is not the agent", () => {
  assert.throws(() => agent.buildAgent("print(1)\n", {}, {}), /AGENT_CONFIG/);
});

test("agentSources: the site's files, or the bundled ones when offline / on an error page", async () => {
  const site = async url => ({ ok: true, text: async () => (url.includes(agent.AGENT) ? "﻿" + src.replace("AGENT_VERSION =", "# from site\nAGENT_VERSION =") : "{\"x\":1}") });
  const a = await agent.agentSources("https://s", bundled, site);
  assert.equal(a.fromSite, true);
  assert.match(a.src, /# from site/);
  assert.equal(a.files["woda.json"], "{\"x\":1}");

  const b = await agent.agentSources("https://s", bundled, async () => { throw new Error("offline"); });
  assert.equal(b.fromSite, false);
  assert.equal(b.src, src.replace(/^﻿/, ""));

  const c = await agent.agentSources("https://s", bundled, async () => ({ ok: true, text: async () => "<html>login</html>" }));
  assert.equal(c.fromSite, false);
  assert.match(c.src, /^AGENT_CONFIG = None/m);
});

test("cleanEnv drops what an AppImage sets and widens PATH", () => {
  const e = agent.cleanEnv({ PATH: "/x", LD_LIBRARY_PATH: "/tmp/.mount/usr/lib", PYTHONHOME: "/y", HOME: "/h" });
  assert.equal(e.LD_LIBRARY_PATH, undefined);
  assert.equal(e.PYTHONHOME, undefined);
  assert.equal(e.HOME, "/h");
  assert.ok(e.PATH.startsWith("/x:") && e.PATH.includes("/usr/bin"));
});

test("findPython finds python3 here", async () => {
  const p = await agent.findPython("linux");
  assert.ok(p && /^3\.\d+\.\d+$/.test(p.version));
});

test("status of an empty folder", () => {
  const s = agent.status(fs.mkdtempSync(path.join(os.tmpdir(), "hm-")));
  assert.equal(s.installed, false);
  assert.deepEqual(s.options, { interval: "1h", shareText: false, shareProjects: false });
});
