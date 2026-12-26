import { addDays } from "@/lib/progress";

// The rules of the parent view, shared by the browser and the server. Codes work as in group.ts.

/** For one learner. */
export const MAX_PARENTS = 4;
/** For one parent. */
export const MAX_CHILDREN = 10;

/** Chosen from a list, so that nobody can write anything to a child. The ids are stored. */
export const RELATIONS = [
  { id: "mother", label: "Mother" },
  { id: "father", label: "Father" },
  { id: "grandparent", label: "Grandparent" },
  { id: "guardian", label: "Guardian" },
  { id: "family", label: "Another family member" },
] as const;
export type Relation = (typeof RELATIONS)[number]["id"];
export const findRelation = (id: unknown) => RELATIONS.find((relation) => relation.id === id);

const NAMES: Record<Relation, string> = {
  mother: "your mother",
  father: "your father",
  grandparent: "your grandparent",
  guardian: "your guardian",
  family: "someone in your family",
};

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** For the learner: "Your mother and your father", or "" for nobody. */
export function namePeople(relations: string[]): string {
  const names = relations.map((id) => NAMES[findRelation(id)?.id ?? "family"]);
  if (names.length === 0) return "";
  const last = names.pop()!;
  return capital(names.length > 0 ? `${names.join(", ")} and ${last}` : last);
}

export const SHOWN_DAYS = 28;

/** The last four weeks, ending today, and if each day had any studying. */
export function lastFourWeeks(days: string[], today: string) {
  const studied = new Set(days);
  return Array.from({ length: SHOWN_DAYS }, (_, index) => {
    const day = addDays(today, index - SHOWN_DAYS + 1);
    return { day, isStudied: studied.has(day) };
  });
}
