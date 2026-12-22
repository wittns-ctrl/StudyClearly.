// The ids are stored with each chat: labels can change freely, but keep old ids.
export const CATEGORIES = [
  { id: "general", label: "General", hint: "Anything you are studying" },
  { id: "mathematics", label: "Mathematics", hint: "From arithmetic to calculus" },
  { id: "sciences", label: "Sciences", hint: "Biology, chemistry, physics" },
  { id: "languages", label: "Languages", hint: "Grammar, writing, reading" },
  {
    id: "humanities_history",
    label: "Humanities and History",
    hint: "People, places and the past",
  },
  { id: "computer_science", label: "Computer Science and Programming", hint: "Code, step by step" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function findCategory(id: unknown) {
  return CATEGORIES.find((category) => category.id === id);
}
