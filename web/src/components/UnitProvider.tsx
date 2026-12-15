"use client";
// The signed-in user's water unit for client components; AppShell fills it in.
// Server components read it with getUnit() from lib/profile.ts.
import { createContext, useContext } from "react";
import type { Unit } from "@/lib/units.mjs";

const UnitContext = createContext<Unit>("l");

export const useUnit = () => useContext(UnitContext);

export default function UnitProvider({ unit, children }: { unit: Unit; children: React.ReactNode }) {
  return <UnitContext.Provider value={unit}>{children}</UnitContext.Provider>;
}
