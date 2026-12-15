// How a user wants to see water: litres or US gallons. Everything is counted, stored and compared in
// litres; only the display changes. Safe to import in client components.

/** @typedef {"l" | "gal"} Unit */

/** litres in one US gallon */
export const GALLON = 3.785411784;
const OZ_PER_GALLON = 128;
/** litres in a cubic mile and a cubic kilometre (seas and oceans on the /bucket ladder) */
const MI3 = 4.168181825e12;
const KM3 = 1e12;

/** @type {readonly { id: Unit, pl: string, en: string }[]} */
export const UNITS = [
  { id: "l", pl: "Litry", en: "Litres" },
  { id: "gal", pl: "Galony (US)", en: "US gallons" },
];

/** @param {unknown} v @returns {v is Unit} */
export const isUnit = v => v === "l" || v === "gal";

/** @param {number} n @param {string} lang @param {string} sym */
function amount(n, lang, sym) {
  const loc = lang === "en" ? "en-US" : "pl-PL";
  if (n > 0 && n < 0.01) return `< ${(0.01).toLocaleString(loc)} ${sym}`;
  return `${n.toLocaleString(loc, { maximumFractionDigits: n >= 100 ? 0 : n >= 10 ? 1 : 2 })} ${sym}`;
}

/**
 * An amount of water given in litres, in the user's unit. Below a tenth of a gallon it is shown in
 * fluid ounces, because a single prompt would otherwise always be "< 0.01 gal".
 * @param {number} litres @param {"pl" | "en"} lang @param {Unit} unit
 */
export function fmtWater(litres, lang, unit) {
  if (unit !== "gal") return amount(litres, lang, "l");
  const gal = litres / GALLON;
  return gal > 0 && gal < 0.1 ? amount(gal * OZ_PER_GALLON, lang, "fl oz") : amount(gal, lang, "gal");
}

/** Water per prompt: millilitres below a litre. @param {number} litres @param {"pl" | "en"} lang @param {Unit} unit */
export function fmtPerPrompt(litres, lang, unit) {
  if (unit === "gal" || litres >= 1) return fmtWater(litres, lang, unit);
  return `${Math.round(litres * 1000).toLocaleString(lang === "en" ? "en-US" : "pl-PL")} ml`;
}

/** Like fmtWater, but cubic kilometres / miles for seas and oceans. @param {number} litres @param {"pl" | "en"} lang @param {Unit} unit */
export function fmtVolume(litres, lang, unit) {
  if (litres < KM3) return fmtWater(litres, lang, unit);
  return unit === "gal" ? amount(litres / MI3, lang, "mi³") : amount(litres / KM3, lang, "km³");
}

/** The size of a half-litre bottle. @param {"pl" | "en"} lang @param {Unit} unit */
export const bottleSize = (lang, unit) => amount(unit === "gal" ? (0.5 / GALLON) * OZ_PER_GALLON : 0.5, lang, unit === "gal" ? "fl oz" : "l");

/** A number typed in the user's unit, as litres. @param {number} value @param {Unit} unit */
export const toLitres = (value, unit) => (unit === "gal" ? value * GALLON : value);
