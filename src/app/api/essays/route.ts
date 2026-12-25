import { getUser } from "@/lib/account";
import { readEnvelope, type SaveReply } from "@/lib/auto-save";
import { MAX_ESSAYS, readEssay } from "@/lib/essay";
import { saveEssay } from "@/lib/essays";
import { isObject } from "@/lib/quiz";

// Saves an essay while the learner writes. Not a server action, because the last save must still
// arrive when the page is closed.

const FAILED = {
  code: "failed",
  error: "Your essay could not be saved. Please try again.",
} as const;

const PROBLEMS = {
  changed:
    "This essay was changed on another screen. Keep your words as a new essay, or drop them and see the newest text.",
  gone: "This essay was deleted on another screen. You can keep your words as a new essay.",
  limit: `You have ${MAX_ESSAYS} essays, which is the most Sage can keep. Delete some old ones to save this one.`,
};

export async function POST(request: Request) {
  const reply = await save(await request.json().catch(() => null));
  return Response.json(reply, { status: "ok" in reply ? 200 : 422 });
}

async function save(body: unknown): Promise<SaveReply> {
  try {
    const user = await getUser();
    if (!user) return { ...FAILED, error: "Please log in again to continue." };
    const essay = isObject(body) ? readEssay(body) : null;
    const envelope = readEnvelope(body);
    if (!essay || !envelope) return FAILED;
    const status = await saveEssay(user.id, { ...essay, ...envelope });
    return status === "ok" ? { ok: true } : { code: status, error: PROBLEMS[status] };
  } catch (error) {
    console.error("Could not save an essay:", error instanceof Error ? error.message : error);
    return FAILED;
  }
}
