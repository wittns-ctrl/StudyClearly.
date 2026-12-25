"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { requireUser } from "@/lib/account";
import { attempt } from "@/lib/attempt";
import { isUuid } from "@/lib/chats";
import { acceptParent, endFamilyLink, enterFamilyCode, makeFamilyCode } from "@/lib/families";
import { findRelation, MAX_CHILDREN, MAX_PARENTS } from "@/lib/family";
import { readCode } from "@/lib/group";
import { cleanName, nameProblem } from "@/lib/shared-text";

export type FamilyState = { error?: string };

const GONE = "This is not here any more. Reload the page.";

export async function makeCodeAction(): Promise<FamilyState> {
  const user = await requireUser();
  const status = await attempt(() => makeFamilyCode(user.id));
  if (typeof status === "object") return status;
  if (status === "limit") {
    return { error: `${MAX_PARENTS} people is the most. Remove one of them first.` };
  }
  refresh();
  return {};
}

export async function acceptParentAction(linkId: string): Promise<FamilyState> {
  const user = await requireUser();
  if (!isUuid(linkId)) return { error: GONE };
  const result = await attempt(async () =>
    (await acceptParent(user.id, linkId)) ? {} : { error: GONE },
  );
  refresh();
  return result;
}

/** The learner says no, or either of them ends it. */
export async function endLinkAction(linkId: string, isChildPage = false): Promise<FamilyState> {
  const user = await requireUser();
  if (!isUuid(linkId)) return { error: GONE };
  const result = await attempt(async () => {
    await endFamilyLink(user.id, linkId);
    return {} as FamilyState;
  });
  if (isChildPage && !result.error) redirect("/family", RedirectType.replace);
  refresh();
  return result;
}

const CODE_PROBLEMS = {
  none: "This code does not work. Check it, or ask your child to make a new one.",
  own: "This is your own code. A parent types it in their own account.",
  already: "You are connected to this child already. Look on the Family page.",
  limit: `You follow ${MAX_CHILDREN} children, which is the most.`,
};

export async function enterCodeAction(
  _state: FamilyState,
  formData: FormData,
): Promise<FamilyState> {
  const user = await requireUser();
  const code = readCode(formData.get("code"));
  if (!code) return { error: CODE_PROBLEMS.none };
  // Only the parent sees this name, so it needs no safety check.
  const name = cleanName(String(formData.get("name") ?? ""));
  const problem = nameProblem(name);
  if (problem) return { error: `Your child's name: ${problem}` };
  const relation = findRelation(formData.get("relation"));
  if (!relation) return { error: "Choose who you are." };
  const status = await attempt(() => enterFamilyCode(user.id, code, relation.id, name));
  if (typeof status === "object") return status;
  if (status !== "ok") return { error: CODE_PROBLEMS[status] };
  redirect("/family", RedirectType.replace);
}
