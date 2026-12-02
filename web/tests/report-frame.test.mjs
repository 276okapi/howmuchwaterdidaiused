import test from "node:test";
import assert from "node:assert/strict";
import {
  nextIframeHash,
  normalizeReportPath,
  reportFrameSrc,
  viewOfReportHash,
} from "../src/lib/report-frame.mjs";

test("normalizeReportPath strips trailing slashes and defaults safely", () => {
  assert.equal(normalizeReportPath("/days"), "/days");
  assert.equal(normalizeReportPath("/days/"), "/days");
  assert.equal(normalizeReportPath("/prompts/"), "/prompts");
  assert.equal(normalizeReportPath("/dashboard/"), "/dashboard");
  assert.equal(normalizeReportPath("/"), "/dashboard");
});

test("reportFrameSrc builds initial URL cleanly even with trailing slash", () => {
  assert.equal(reportFrameSrc("/days/"), "/report/view#dzien");
  assert.equal(reportFrameSrc("/prompts"), "/report/view#prompty");
  assert.equal(reportFrameSrc("/dashboard"), "/report/view#pulpit");
});

test("nextIframeHash never mutates about:blank while /report/view is still loading", () => {
  // Reproduces the /days white-screen race: about:blank is same-origin with empty hash ""
  assert.equal(nextIframeHash("blank", "", "/days"), null);
  assert.equal(nextIframeHash("", "", "/days"), null);
});

test("nextIframeHash syncs hash once /report/view has loaded and preserves day sub-hashes", () => {
  assert.equal(nextIframeHash("/report/view", "#pulpit", "/days"), "#dzien");
  assert.equal(nextIframeHash("/report/view", "#pulpit", "/days/"), "#dzien");
  assert.equal(nextIframeHash("/report/view", "#dzien/2026-11-25", "/days"), null);
  assert.equal(nextIframeHash("/report/view", "#dzien/2026-11-25", "/prompts"), "#prompty");
});

test("viewOfReportHash maps report hashes back to parent routes", () => {
  assert.equal(viewOfReportHash("#dzien"), "/days");
  assert.equal(viewOfReportHash("#dzien/2026-11-25"), "/days");
  assert.equal(viewOfReportHash("#prompty"), "/prompts");
  assert.equal(viewOfReportHash("#pulpit"), "/dashboard");
  assert.equal(viewOfReportHash(""), "/dashboard");
});
