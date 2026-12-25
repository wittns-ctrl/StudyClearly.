import "server-only";
import { randomInt } from "node:crypto";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/account";
import { call, callRepeatable } from "@/lib/answers";
import { getDeck } from "@/lib/cards";
import { findCategory, type CategoryId } from "@/lib/categories";
import {
  CODE_LENGTH,
  CODE_LETTERS,
  MAX_GROUP_ITEMS,
  MAX_GROUPS,
  MAX_MEMBERS,
  MAX_SHARED_CARDS,
  readSharedItem,
  SHARES_PER_DAY,
  type ItemKind,
  type ReportReason,
  type SharedItem,
} from "@/lib/group";
import { MAX_NOTES } from "@/lib/note";
import { getNote } from "@/lib/notes";
import { readQuestions } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/server";

// Study groups. Nobody can read the tables; everything goes through database functions that need
// the secret key and check what the user may see. See 20270114090000_study_groups.sql.

/** For learners who report something, such as "Child Helpline: 116". */
export const CHILD_HELPLINE = process.env.CHILD_HELPLINE?.trim() ?? "";
/** Groups stay closed until there is a number that the team has checked. */
export const GROUPS_OPEN = CHILD_HELPLINE !== "";

export async function requireGroupUser() {
  return GROUPS_OPEN ? requireUser() : notFound();
}

/** For a group or a class. */
export const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

export type GroupSummary = {
  id: string;
  name: string;
  status: "waiting" | "member";
  members: number;
  /** People who want to join, for the owner. */
  waiting: number;
  items: number;
};
export const listGroups = (userId: string) =>
  call<GroupSummary[]>("list_groups", { p_user_id: userId });

export type GroupItem = {
  id: string;
  kind: ItemKind;
  category: string;
  title: string;
  createdAt: string;
  by: string;
  memberId: string;
  isMine: boolean;
  cheers: { cheer: string; name: string; isMine: boolean }[];
};
export type GroupPerson = {
  id: string;
  name: string;
  isWaiting: boolean;
  isOwner: boolean;
  isMe: boolean;
  /** By the user. Nobody learns that they were blocked. */
  isBlocked: boolean;
};
export type Group =
  | { status: "waiting"; id: string; name: string; myName: string }
  | {
      status: "member";
      id: string;
      name: string;
      myName: string;
      isOwner: boolean;
      /** For the owner, until it ends. */
      code: string | null;
      codeUntil: string | null;
      people: GroupPerson[];
      items: GroupItem[];
    };

/** Null for someone who is not in the group. */
export const loadGroup = (userId: string, groupId: string) =>
  call<Group | null>("load_group", { p_user_id: userId, p_group_id: groupId });

export type OpenItem = GroupItem & {
  groupId: string;
  group: string;
  isOwner: boolean;
  shared: SharedItem;
};

export async function loadGroupItem(userId: string, itemId: string): Promise<OpenItem | null> {
  const item = await call<(GroupItem & Omit<OpenItem, "shared"> & { content: unknown }) | null>(
    "load_group_item",
    { p_user_id: userId, p_item_id: itemId },
  );
  if (!item) return null;
  const { content, ...rest } = item;
  const shared = readSharedItem(item.kind, content);
  return shared && { ...rest, shared };
}

export function createGroup(userId: string, name: string, ownName: string) {
  return call<{ status: "ok"; id: string } | { status: "limit" }>("create_group", {
    p_user_id: userId,
    p_name: name,
    p_own_name: ownName,
    p_code: newCode(),
    p_limit: MAX_GROUPS,
  });
}

export function joinGroup(userId: string, code: string, name: string) {
  return call<{ status: "ok"; id: string } | { status: "none" | "name" | "full" | "limit" }>(
    "join_group",
    {
      p_user_id: userId,
      p_code: code,
      p_name: name,
      p_max_members: MAX_MEMBERS,
      p_limit: MAX_GROUPS,
    },
  );
}

export function answerRequest(userId: string, memberId: string, accepts: boolean) {
  return call<"ok" | "full" | "none">("answer_group_request", {
    p_user_id: userId,
    p_member_id: memberId,
    p_accepts: accepts,
    p_max_members: MAX_MEMBERS,
  });
}

export const removeMember = (userId: string, memberId: string) =>
  call<boolean>("remove_group_member", { p_user_id: userId, p_member_id: memberId });

export const blockMember = (userId: string, memberId: string, blocks: boolean) =>
  call<boolean>("block_group_member", {
    p_user_id: userId,
    p_member_id: memberId,
    p_blocks: blocks,
  });

export const leaveGroup = (userId: string, groupId: string) =>
  callRepeatable("leave_group", { p_user_id: userId, p_group_id: groupId });

export const closeGroup = (userId: string, groupId: string) =>
  call<boolean>("close_group", { p_user_id: userId, p_group_id: groupId });

export const renewCode = (userId: string, groupId: string) =>
  call<boolean>("renew_group_code", {
    p_user_id: userId,
    p_group_id: groupId,
    p_code: newCode(),
  });

export function shareItem(
  userId: string,
  groupId: string,
  itemId: string,
  { title, category, item }: Shareable,
) {
  return call<"ok" | "limit" | "full" | "none">("share_group_item", {
    p_user_id: userId,
    p_group_id: groupId,
    p_item_id: itemId,
    p_kind: item.kind,
    p_category: category,
    p_title: title,
    p_content: item.content,
    p_day_limit: SHARES_PER_DAY,
    p_max_items: MAX_GROUP_ITEMS,
  });
}

export const removeItem = (userId: string, itemId: string) =>
  call<boolean>("remove_group_item", { p_user_id: userId, p_item_id: itemId });

export const cheerItem = (userId: string, itemId: string, cheer: string | null) =>
  call<boolean>("cheer_group_item", { p_user_id: userId, p_item_id: itemId, p_cheer: cheer });

/** Saves an item as the user's own. The id is of the quiz, the note, or the topic of the cards. */
export const copyGroupItem = (userId: string, itemId: string) =>
  call<{ status: "ok"; id: string } | { status: "limit" } | { status: "none" }>("copy_group_item", {
    p_user_id: userId,
    p_item_id: itemId,
    p_note_limit: MAX_NOTES,
  });

/** Reports an item, or a person when `itemId` is null. */
export function addReport(
  userId: string,
  about: { memberId: string | null; itemId: string | null; content: string },
  reason: ReportReason,
  details: string,
) {
  return call<"ok" | "limit" | "none">("add_report", {
    p_reporter_id: userId,
    p_member_id: about.memberId,
    p_item_id: about.itemId,
    p_content: about.content,
    p_reason: reason,
    p_details: details,
  });
}

export type Shareable = { title: string; category: CategoryId; item: SharedItem };

/** One of the user's own things, as a copy. Null if it is gone or empty. */
export async function readOwn(kind: unknown, id: unknown): Promise<Shareable | null> {
  if (kind === "note") {
    const note = await getNote(id);
    if (!note?.content.trim()) return null;
    return {
      title: note.title,
      category: note.category,
      item: { kind, content: { text: note.content } },
    };
  }
  if (kind === "cards") {
    const topicId = Number(id);
    const deck = Number.isSafeInteger(topicId) ? await getDeck(topicId, MAX_SHARED_CARDS) : null;
    if (!deck?.cards.length) return null;
    const cards = deck.cards.map(({ front, back }) => ({ front, back })).reverse();
    return {
      title: deck.name,
      category: findCategory(deck.category)?.id ?? "general",
      item: { kind, content: { cards } },
    };
  }
  if (kind !== "quiz") return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quizzes")
    .select("questions, topics!inner(name, category)")
    .eq("id", String(id))
    .maybeSingle<{ questions: unknown; topics: { name: string; category: string } }>();
  if (error) throw new Error("Could not load the quiz", { cause: error });
  const questions = readQuestions(data?.questions);
  if (!data || !questions) return null;
  return {
    title: data.topics.name,
    category: findCategory(data.topics.category)?.id ?? "general",
    item: { kind, content: { questions } },
  };
}

const SHOWN_QUIZZES = 30;

/** The user's newest quizzes that they made themselves, not copies from a group or a class. */
export async function listOwnQuizzes() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quizzes")
    .select("id, created_at, topics!inner(name, category)")
    .not("questions", "is", null)
    .is("group_item_id", null)
    .is("class_quiz_id", null)
    .order("created_at", { ascending: false })
    .limit(SHOWN_QUIZZES)
    .overrideTypes<
      { id: string; created_at: string; topics: { name: string; category: string } }[],
      { merge: false }
    >();
  if (error) throw new Error("Could not load quizzes", { cause: error });
  return data.map(({ id, created_at, topics }) => ({
    id,
    title: topics.name,
    category: topics.category,
    createdAt: created_at,
  }));
}
