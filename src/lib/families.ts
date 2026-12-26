import "server-only";
import { call, callRepeatable } from "@/lib/answers";
import { MAX_CHILDREN, MAX_PARENTS, type Relation } from "@/lib/family";
import { newCode } from "@/lib/groups";
import { utcDay, type TopicLevel } from "@/lib/progress";
import type { Badge } from "@/lib/study-progress";

// The parent view. Nobody can read the table; everything goes through database functions that need
// the secret key and check who is asking. See 20270117090000_family.sql.

export type Family = {
  /** Null when there is none, or it was used or has ended. */
  code: { code: string; until: string } | null;
  /** The people who see this user's progress, or ask to. */
  parents: { id: string; relation: string; isAccepted: boolean }[];
  /** The learners whose progress this user sees, or asked to see. */
  children: { id: string; name: string; isAccepted: boolean }[];
};
export const loadFamily = (userId: string) => call<Family>("load_family", { p_user_id: userId });

export type ChildProgress = {
  name: string;
  /** UTC days in the last four weeks, such as "2027-01-04". */
  days: string[];
  topics: { id: number; name: string; category: string; level: TopicLevel }[];
  badges: Badge[];
};
/** Null unless the learner said yes to this user. */
export async function loadChild(userId: string, linkId: string) {
  const child = await call<ChildProgress | null>("load_child", {
    p_user_id: userId,
    p_link_id: linkId,
  });
  return child && { ...child, today: utcDay(Date.now()) };
}

export const makeFamilyCode = (userId: string) =>
  call<"ok" | "limit">("make_family_code", {
    p_user_id: userId,
    p_code: newCode(),
    p_limit: MAX_PARENTS,
  });

export function enterFamilyCode(
  userId: string,
  code: string,
  relation: Relation,
  childName: string,
) {
  return call<"ok" | "own" | "already" | "limit" | "none">("enter_family_code", {
    p_user_id: userId,
    p_code: code,
    p_relation: relation,
    p_child_name: childName,
    p_limit: MAX_CHILDREN,
  });
}

export const acceptParent = (userId: string, linkId: string) =>
  call<boolean>("accept_parent", { p_user_id: userId, p_link_id: linkId });

export const endFamilyLink = (userId: string, linkId: string) =>
  callRepeatable("end_family_link", { p_user_id: userId, p_link_id: linkId });
