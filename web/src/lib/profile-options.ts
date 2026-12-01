// Answers for the "About you" screen. Safe to import in client components.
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

export type Profile = { gender: string; occupation: string; occupationOther: string | null };
export const isGender = (v: unknown) => GENDERS.some(g => g.id === v);
export const isOccupation = (v: unknown) => OCCUPATIONS.some(o => o.id === v);
