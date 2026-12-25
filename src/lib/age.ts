import { isObject } from "@/lib/quiz";

// The rules about age. The database copies the state of an account into its log-in token; see
// sync_access() in 20270113090000_ages_and_safety.sql.

export const AGE_GROUPS = [
  { id: "under_13", label: "Under 13" },
  { id: "13_15", label: "13 to 15" },
  { id: "16_17", label: "16 or 17" },
  { id: "adult", label: "18 or over" },
] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number]["id"];

export const findAgeGroup = (id: unknown) => AGE_GROUPS.find((group) => group.id === id);

export type AccountState =
  | "ready"
  /** Never asked, or more than a year ago. */
  | "choose"
  /** 13 to 15, without a parent's yes. */
  | "ask_parent"
  | "too_young";

/** Reads `app_metadata` of the log-in token, which users cannot change themselves. */
export function readAccess(
  appMetadata: unknown,
  now = Date.now(),
): { state: AccountState; ageGroup: AgeGroup | null } {
  const access = isObject(appMetadata) ? appMetadata.access : null;
  const ageGroup = isObject(access) ? findAgeGroup(access.age)?.id : undefined;
  if (!isObject(access) || !ageGroup) return { state: "choose", ageGroup: null };
  if (ageGroup === "under_13") return { state: "too_young", ageGroup };
  // An unreadable date counts as passed.
  if (!(Date.parse(String(access.until)) > now)) return { state: "choose", ageGroup };
  return { state: access.ok === true ? "ready" : "ask_parent", ageGroup };
}
