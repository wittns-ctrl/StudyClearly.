// The ids are stored with each chat: labels can change freely, but keep old ids.
export const CATEGORIES = [
  { id: "general", label: "General" },
  { id: "mathematics", label: "Mathematics" },
  { id: "sciences", label: "Sciences" },
  { id: "languages", label: "Languages" },
  { id: "humanities_history", label: "Humanities and History" },
  { id: "computer_science", label: "Computer Science and Programming" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function findCategory(id: unknown) {
  return CATEGORIES.find((category) => category.id === id);
}
