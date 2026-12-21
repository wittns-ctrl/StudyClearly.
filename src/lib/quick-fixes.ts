// The ids are stored with answers and checked by the database.
export const QUICK_FIXES = [
  { id: "simpler", label: "Simpler" },
  { id: "shorter", label: "Shorter" },
  { id: "more_detail", label: "More detail" },
  { id: "example", label: "Give an example" },
] as const;

export type QuickFixId = (typeof QUICK_FIXES)[number]["id"];

export function findQuickFix(id: unknown) {
  return QUICK_FIXES.find((fix) => fix.id === id);
}
