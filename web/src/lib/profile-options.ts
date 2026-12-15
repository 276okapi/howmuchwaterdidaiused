// Answers for the "About you" screen. Safe to import in client components.
import type { Unit } from "./units.mjs";

export const GENDERS = [
  { id: "female", pl: "Kobieta", en: "Woman" },
  { id: "male", pl: "Mężczyzna", en: "Man" },
  { id: "other", pl: "Inna", en: "Other" },
  { id: "undisclosed", pl: "Wolę nie podawać", en: "Prefer not to say" },
] as const;

export const OCCUPATIONS = [
  { id: "developer", pl: "Programowanie", en: "Software development" },
  { id: "data", pl: "Analiza danych / data science", en: "Data analysis / data science" },
  { id: "design", pl: "Projektowanie (UX / UI / grafika)", en: "Design (UX / UI / graphics)" },
  { id: "product", pl: "Produkt / zarządzanie projektami", en: "Product / project management" },
  { id: "marketing", pl: "Marketing / tworzenie treści", en: "Marketing / content" },
  { id: "research", pl: "Nauka / badania", en: "Science / research" },
  { id: "education", pl: "Edukacja", en: "Education" },
  { id: "student", pl: "Studiuję / uczę się", en: "Student" },
  { id: "other", pl: "Inne", en: "Other" },
] as const;

/** Ranges, not an exact age: enough for comparisons, and nothing more precise to keep. */
export const AGES = [
  { id: "under18", pl: "Poniżej 18 lat", en: "Under 18" },
  { id: "18-24", pl: "18–24", en: "18–24" },
  { id: "25-34", pl: "25–34", en: "25–34" },
  { id: "35-44", pl: "35–44", en: "35–44" },
  { id: "45-54", pl: "45–54", en: "45–54" },
  { id: "55-64", pl: "55–64", en: "55–64" },
  { id: "65plus", pl: "65 lat lub więcej", en: "65 or over" },
  { id: "undisclosed", pl: "Wolę nie podawać", en: "Prefer not to say" },
] as const;

/** age is null for people who answered before the question existed */
export type Profile = { gender: string; occupation: string; occupationOther: string | null; age: string | null; unit: Unit };
export const isAge = (v: unknown) => AGES.some(a => a.id === v);
export const isGender = (v: unknown) => GENDERS.some(g => g.id === v);
export const isOccupation = (v: unknown) => OCCUPATIONS.some(o => o.id === v);
