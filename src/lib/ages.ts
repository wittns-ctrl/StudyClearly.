import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { AgeGroup } from "@/lib/age";
import { call, callRepeatable } from "@/lib/answers";
import { sendMail } from "@/lib/mail";
import { SITE_URL } from "@/lib/site-url";

// Age groups and a parent's yes. See 20270113090000_ages_and_safety.sql.

/** False if the question was answered less than a year ago. */
export function saveAgeGroup(userId: string, ageGroup: AgeGroup) {
  return call<boolean>("set_age_group", { p_user_id: userId, p_age_group: ageGroup });
}

/** The state in the database, which can be newer than the log-in token. */
export function loadAccess(userId: string) {
  return call<{
    age: AgeGroup;
    /** A year has passed, so the question comes back. */
    isOver: boolean;
    parent: "waiting" | "agreed" | "refused" | null;
    /** The parent who has not answered yet. Null when the link has ended. */
    sentTo: string | null;
    answeredAt: string | null;
  } | null>("account_access", { p_user_id: userId });
}

// Only a hash is stored, so that nobody can use the links by reading the database.
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Writes to a parent or guardian with a link to say yes or no. */
export async function askParent(
  userId: string,
  email: string,
): Promise<"ok" | "own" | "limit" | "none" | "failed"> {
  const token = randomBytes(32).toString("base64url");
  const result = await call<"ok" | "own" | "limit" | "none">("ask_parent", {
    p_user_id: userId,
    p_email: email,
    p_token_hash: hash(token),
  });
  if (result !== "ok") return result;
  const learner = (await getParentRequest(token))?.learner ?? "a learner";
  const isSent = await sendMail({
    to: email,
    subject: "A learner needs your yes to use Sage",
    paragraphs: [
      "Hello,",
      `A learner with the address ${learner} wants to use Sage, a website that helps with studying. They told us that they are 13 to 15 years old and that you are their parent or guardian.`,
      "They can use their account only if you agree. Open the page below to see what Sage does and what it stores, and to say yes or no. The link works for 7 days.",
      "Keep this email. With the same link you can take back your yes at any time.",
      "Do you not know this learner? Then you can ignore this email. We delete your address after 7 days.",
    ],
    link: { label: "Read and answer", url: `${SITE_URL}/parent/${token}` },
  });
  if (isSent) return "ok";
  await callRepeatable("forget_parent_request", { p_token_hash: hash(token) });
  return "failed";
}

export type ParentRequest = {
  status: "waiting" | "agreed" | "refused";
  answeredAt: string | null;
  /** Mostly hidden, such as am…@gmail.com. */
  learner: string;
};

/** What a parent's link is about, or null if it has ended. */
export function getParentRequest(token: string) {
  return call<ParentRequest | null>("parent_request", { p_token_hash: hash(token) });
}

/** False if the link has ended. */
export function answerParentRequest(token: string, agrees: boolean) {
  return call<boolean>("answer_parent_request", { p_token_hash: hash(token), p_agrees: agrees });
}
