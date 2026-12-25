import type { NoteText } from "@/lib/note";
import { MAX_KNOWN_VERSIONS, type requestSaveNote, type SaveNoteReply } from "@/lib/note-client";
import { newId } from "@/lib/quiz-client";

/** After the last key, so that typing does not send every letter. */
const SAVE_AFTER_MS = 1_200;
const TRY_AGAIN_MS = 6_000;

export type NoteSaving =
  | { state: "idle" | "saving" | "saved" | "failed" }
  /** Saving again cannot help; the learner has to choose. */
  | { state: "stopped"; code: "changed" | "gone" | "limit"; error: string };

/** Saves a note while it is being written, so that nobody loses words on a weak connection. */
export class NoteSaver {
  noteId: string;
  private isNew: boolean;
  private known: string[];
  /** Null when everything is saved. */
  private unsaved: NoteText | null = null;
  /** What the last failed save held. Trying the same text again must not look like a new save. */
  private failed: { note: NoteText; version: string } | null = null;
  private sending: Promise<void> | null = null;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    /** `version` is null for a new note. */
    { id, version }: { id: string; version: string | null },
    private readonly request: typeof requestSaveNote,
    private readonly onChange: (saving: NoteSaving) => void,
  ) {
    this.noteId = id;
    this.isNew = version === null;
    this.known = version === null ? [] : [version];
  }

  get hasUnsaved() {
    return this.unsaved !== null || this.sending !== null;
  }

  change(note: NoteText) {
    this.unsaved = note;
    if (this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.send(), SAVE_AFTER_MS);
  }

  /** Saves what is left, now. False if that did not work. */
  async flush(): Promise<boolean> {
    while (this.sending) await this.sending;
    await this.send();
    return this.unsaved === null;
  }

  /** The page is being closed or hidden, so there may be no time to wait for an earlier save. */
  leave() {
    void this.send(true);
  }

  /** Goes on with what is on the screen as a note of its own. */
  keepAsNew() {
    this.noteId = newId();
    this.isNew = true;
    this.known = [];
    this.failed = null;
    this.stopped = false;
    void this.send();
  }

  private async send(isLeaving = false): Promise<void> {
    clearTimeout(this.timer);
    const note = this.unsaved;
    // One at a time, so that an older save never arrives after a newer one.
    if (!note || this.stopped || (this.sending && !isLeaving)) return;
    const version = this.failed?.note === note ? this.failed.version : newId();
    const { noteId, isNew, known } = this;
    // The reply may get lost although the save arrived.
    if (!known.includes(version)) {
      this.known = [...known.slice(0, 1), ...known.slice(1).slice(2 - MAX_KNOWN_VERSIONS), version];
    }
    this.unsaved = null;
    this.onChange({ state: "saving" });
    const work = this.request({ ...note, noteId, isNew, known, version }, isLeaving).then(
      (reply) => {
        if (this.sending === work) this.sending = null;
        if (noteId === this.noteId) this.finish(note, version, reply);
      },
    );
    this.sending = work;
    await work;
  }

  private finish(note: NoteText, version: string, reply: SaveNoteReply) {
    if ("ok" in reply) {
      this.isNew = false;
      this.failed = null;
      this.known = this.known.slice(Math.max(0, this.known.indexOf(version)));
      if (!this.unsaved) this.onChange({ state: "saved" });
      else if (!this.stopped && !this.sending) this.change(this.unsaved);
      return;
    }
    // Newer words take the place of the ones that did not arrive.
    this.unsaved ??= note;
    if (reply.code !== "failed") {
      this.stopped = true;
      this.onChange({ state: "stopped", code: reply.code, error: reply.error });
      return;
    }
    this.failed = { note, version };
    this.onChange({ state: "failed" });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.send(), TRY_AGAIN_MS);
  }
}
