import test from "node:test";
import assert from "node:assert/strict";
import { GALLON, bottleSize, fmtPerPrompt, fmtVolume, fmtWater, isUnit, toLitres } from "../src/lib/units.mjs";

test("litres look as before", () => {
  assert.equal(fmtWater(0, "en", "l"), "0 l");
  assert.equal(fmtWater(0.004, "en", "l"), "< 0.01 l");
  assert.equal(fmtWater(0.004, "pl", "l"), "< 0,01 l");
  assert.equal(fmtWater(1.234, "en", "l"), "1.23 l");
  assert.equal(fmtWater(12.34, "en", "l"), "12.3 l");
  assert.equal(fmtWater(1234.5, "en", "l"), "1,235 l");
  assert.equal(fmtPerPrompt(0.045, "en", "l"), "45 ml");
});

test("gallons, and fluid ounces for small amounts", () => {
  assert.equal(fmtWater(GALLON, "en", "gal"), "1 gal");
  assert.equal(fmtWater(GALLON * 1500, "en", "gal"), "1,500 gal");
  assert.equal(fmtWater(0, "en", "gal"), "0 gal");
  assert.equal(fmtWater(0.04, "en", "gal"), "1.35 fl oz");
  assert.equal(fmtPerPrompt(0.04, "pl", "gal"), "1,35 fl oz");
  assert.equal(bottleSize("en", "gal"), "16.9 fl oz");
  assert.equal(fmtVolume(1e12, "en", "l"), "1 km³");
  assert.equal(fmtVolume(1e12, "en", "gal"), "0.24 mi³");
});

test("an amount typed in gallons comes back the same", () => {
  assert.equal(toLitres(10, "l"), 10);
  const stored = Number(toLitres(100, "gal").toFixed(3)); // DECIMAL(20, 3)
  assert.equal(fmtWater(stored, "en", "gal"), "100 gal");
  assert.ok(isUnit("gal") && !isUnit("oz") && !isUnit(undefined));
});
