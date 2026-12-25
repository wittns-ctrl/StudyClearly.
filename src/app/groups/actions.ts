"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { checkShared } from "@/lib/ai/shared";
import { isUuid } from "@/lib/chats";
import {
  findCheer,
  findReason,
  itemText,
  MAX_GROUP_NAME,
  MAX_GROUPS,
  MAX_MEMBERS,
  MAX_REPORT_DETAILS,
  readCode,
  SHARES_PER_DAY,
} from "@/lib/group";
import {
  addReport,
  answerRequest,
  blockMember,
  cheerItem,
  closeGroup,
  copyGroupItem,
  createGroup,
  joinGroup,
  leaveGroup,
  loadGroup,
  loadGroupItem,
  readOwn,
  removeItem,
  removeMember,
  renewCode,
  requireGroupUser,
  shareItem,
} from "@/lib/groups";
import { tellSafetyTeam } from "@/lib/safety";
import { cleanName, hasContactDetails, nameProblem } from "@/lib/shared-text";

export type GroupResult = { error?: string };

const FAILED = "Something went wrong. Please try again.";
const GONE = "This is not here any more. Reload the page.";
const NO_CONTACTS = "Leave out phone numbers, email addresses and links.";

/** Our own failures are logged, and the learner can try again. */
async function attempt<T>(work: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await work();
  } catch (error) {
    console.error("Study group failed:", error instanceof Error ? error.message : error);
    return { error: FAILED };
  }
}

export async function createGroupAction(
  _state: GroupResult,
  formData: FormData,
): Promise<GroupResult> {
  const user = await requireGroupUser();
  const name = cleanName(String(formData.get("group") ?? ""));
  const ownName = cleanName(String(formData.get("name") ?? ""));
  if (!name || name.length > MAX_GROUP_NAME) {
    return { error: `Give the group a name of up to ${MAX_GROUP_NAME} letters.` };
  }
  if (hasContactDetails(name)) return { error: NO_CONTACTS };
  const problem = nameProblem(ownName);
  if (problem) return { error: `Your name: ${problem}` };
  const made = await attempt(async () => {
    const unsafe = await checkShared(`${name}\n${ownName}`);
    return unsafe ? { error: unsafe } : createGroup(user.id, name, ownName);
  });
  if ("error" in made) return made;
  if (made.status === "limit") {
    return { error: `You are in ${MAX_GROUPS} groups, which is the most. Leave one first.` };
  }
  redirect(`/groups/${made.id}`, RedirectType.replace);
}

const JOIN_PROBLEMS = {
  none: "This code does not work. Check it, or ask for a new one.",
  name: "Someone in this group has this name already. Choose another one.",
  age: "Adults and learners under 18 cannot be in the same group.",
  full: `This group is full. A group has room for ${MAX_MEMBERS} people.`,
  limit: `You are in ${MAX_GROUPS} groups, which is the most. Leave one first.`,
};

export async function joinGroupAction(
  _state: GroupResult,
  formData: FormData,
): Promise<GroupResult> {
  const user = await requireGroupUser();
  const code = readCode(formData.get("code"));
  if (!code) return { error: JOIN_PROBLEMS.none };
  const name = cleanName(String(formData.get("name") ?? ""));
  const problem = nameProblem(name);
  if (problem) return { error: `Your name: ${problem}` };
  const joined = await attempt(async () => {
    const unsafe = await checkShared(name);
    return unsafe ? { error: unsafe } : joinGroup(user.id, code, name);
  });
  if ("error" in joined) return joined;
  if (joined.status !== "ok") return { error: JOIN_PROBLEMS[joined.status] };
  redirect(`/groups/${joined.id}`, RedirectType.replace);
}

/** Runs a change that says whether it worked, then shows the newest page. */
async function change(
  ids: string[],
  work: (userId: string) => Promise<boolean | void>,
): Promise<GroupResult> {
  const user = await requireGroupUser();
  if (!ids.every(isUuid)) return { error: GONE };
  const result = await attempt(async () =>
    (await work(user.id)) === false ? { error: GONE } : {},
  );
  refresh();
  return result;
}

export async function answerRequestAction(
  memberId: string,
  accepts: boolean,
): Promise<GroupResult> {
  const user = await requireGroupUser();
  if (!isUuid(memberId)) return { error: GONE };
  const status = await attempt(() => answerRequest(user.id, memberId, accepts === true));
  refresh();
  if (typeof status === "object") return status;
  if (status === "full") return { error: JOIN_PROBLEMS.full };
  return status === "none" ? { error: "This person cannot join any more." } : {};
}

export async function removeMemberAction(memberId: string): Promise<GroupResult> {
  return change([memberId], (userId) => removeMember(userId, memberId));
}

export async function blockMemberAction(memberId: string, blocks: boolean): Promise<GroupResult> {
  return change([memberId], (userId) => blockMember(userId, memberId, blocks === true));
}

export async function renewCodeAction(groupId: string): Promise<GroupResult> {
  return change([groupId], (userId) => renewCode(userId, groupId));
}

export async function cheerAction(itemId: string, cheer: string | null): Promise<GroupResult> {
  const known = findCheer(cheer)?.id ?? null;
  return change([itemId], (userId) => cheerItem(userId, itemId, known));
}

export async function leaveGroupAction(groupId: string): Promise<GroupResult> {
  const result = await change([groupId], (userId) => leaveGroup(userId, groupId));
  return result.error ? result : redirect("/groups", RedirectType.replace);
}

export async function closeGroupAction(groupId: string): Promise<GroupResult> {
  const result = await change([groupId], (userId) => closeGroup(userId, groupId));
  return result.error ? result : redirect("/groups", RedirectType.replace);
}

export async function removeItemAction(groupId: string, itemId: string): Promise<GroupResult> {
  const result = await change([groupId, itemId], (userId) => removeItem(userId, itemId));
  return result.error ? result : redirect(`/groups/${groupId}`, RedirectType.replace);
}

/** `itemId` is chosen by the browser, so that sharing twice makes one. */
export async function shareAction(
  groupId: string,
  itemId: string,
  kind: string,
  ownId: string,
): Promise<GroupResult> {
  const user = await requireGroupUser();
  if (!isUuid(groupId) || !isUuid(itemId)) return { error: GONE };
  if (kind !== "cards" && !isUuid(ownId)) return { error: GONE };
  const status = await attempt(async () => {
    const [group, own] = await Promise.all([loadGroup(user.id, groupId), readOwn(kind, ownId)]);
    if (group?.status !== "member" || !own) return "none";
    const text = itemText(own.title, own.item);
    if (hasContactDetails(text)) {
      return {
        error:
          "This has a phone number, an email address or a link in it. Take it out first, so that everyone stays safe.",
      };
    }
    const unsafe = await checkShared(text);
    return unsafe ? { error: unsafe } : shareItem(user.id, groupId, itemId, own);
  });
  if (typeof status === "object") return status;
  if (status === "none") return { error: GONE };
  if (status === "limit") {
    return { error: `You shared ${SHARES_PER_DAY} things today. You can share more tomorrow.` };
  }
  if (status === "full") return { error: "This group is full of things. Remove some old ones." };
  redirect(`/groups/${groupId}`, RedirectType.replace);
}

/** Saves a copy of a note or of flashcards, and opens it. */
export async function copyAction(itemId: string, kind: "note" | "cards"): Promise<GroupResult> {
  const user = await requireGroupUser();
  if (!isUuid(itemId)) return { error: GONE };
  const copy = await attempt(() => copyGroupItem(user.id, itemId));
  if ("error" in copy) return copy;
  if (copy.status === "limit") return { error: "You have no room for more notes. Delete some." };
  if (copy.status === "none") return { error: GONE };
  redirect(kind === "note" ? `/notes/${copy.id}` : `/flashcards/${copy.id}`);
}

export type ReportTarget = { itemId: string } | { memberId: string };

export async function reportAction(
  target: ReportTarget,
  reason: string,
  details: string,
): Promise<GroupResult> {
  const user = await requireGroupUser();
  const why = findReason(reason)?.id;
  if (!why) return { error: "Choose what is wrong." };
  const itemId = "itemId" in target ? target.itemId : null;
  const memberId = "memberId" in target ? target.memberId : null;
  if (!isUuid(itemId ?? memberId)) return { error: GONE };
  const status = await attempt(async () => {
    const item = itemId ? await loadGroupItem(user.id, itemId) : null;
    // A second tap: the report is in, and the item is hidden already.
    if (itemId && !item) return "ok";
    return addReport(
      user.id,
      { itemId, memberId, content: item ? itemText(item.title, item.shared) : "" },
      why,
      String(details).replace(/\0/g, "").trim().slice(0, MAX_REPORT_DETAILS),
    );
  });
  if (typeof status === "object") return status;
  if (status === "none") return { error: GONE };
  if (status === "limit") {
    return { error: "You sent many reports today. If you are in danger, talk to an adult now." };
  }
  after(() =>
    tellSafetyTeam().catch((error) => console.error("Could not tell the safety team:", error)),
  );
  return {};
}
