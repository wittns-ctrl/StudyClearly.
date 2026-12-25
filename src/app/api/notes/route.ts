import { getUser } from "@/lib/account";
import { isUuid } from "@/lib/chats";
import { MAX_NOTES, readNote } from "@/lib/note";
import { MAX_KNOWN_VERSIONS, type SaveNoteReply } from "@/lib/note-client";
import { saveNote } from "@/lib/notes";
import { isObject } from "@/lib/quiz";

// Saves a note while the learner writes. Not a server action, because the last save must still
// arrive when the page is closed.

const FAILED = { code: "failed", error: "Your note could not be saved." } as const;

const PROBLEMS = {
  changed:
    "This note was changed on another screen. Keep your words as a new note, or drop them and see the newest text.",
  gone: "This note was deleted on another screen. You can keep your words as a new note.",
  limit: `You have ${MAX_NOTES} notes, which is the most Sage can keep. Delete some old ones to save this one.`,
};

export async function POST(request: Request) {
  const reply = await save(await request.json().catch(() => null));
  return Response.json(reply, { status: "ok" in reply ? 200 : 422 });
}

async function save(body: unknown): Promise<SaveNoteReply> {
  try {
    const user = await getUser();
    if (!user) return { ...FAILED, error: "Please log in again to continue." };
    const note = isObject(body) ? readNote(body) : null;
    if (!note || !isObject(body)) return FAILED;
    const { noteId, version, known, isNew } = body;
    if (!isUuid(noteId) || !isUuid(version) || !Array.isArray(known)) return FAILED;
    if (known.length > MAX_KNOWN_VERSIONS || !known.every(isUuid)) return FAILED;
    const status = await saveNote(user.id, {
      ...note,
      id: noteId,
      version,
      known,
      isNew: isNew === true,
    });
    return status === "ok" ? { ok: true } : { code: status, error: PROBLEMS[status] };
  } catch (error) {
    console.error("Could not save a note:", error instanceof Error ? error.message : error);
    return FAILED;
  }
}
