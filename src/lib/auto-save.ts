import { isObject } from "@/lib/quiz";
import { newId } from "@/lib/quiz-client";

// Saves notes and essays while they are being written, so that nobody loses words on a weak
// connection. See save_note() in 20270111090000_notes.sql for how the server compares versions.

/** What the browser sends with each save, beside the text. */
export type SaveEnvelope = {
  id: string;
  /** Not saved yet, as far as this screen knows. */
  isNew: boolean;
  /** A new id for this save. */
  version: string;
  /** The versions this screen knows. */
  known: string[];
  /** The one whose words are kept as a new one. */
  copyOf: string | null;
};

export type SaveProblem = "changed" | "gone" | "limit";
export type SaveReply =
  | { ok: true }
  /**
   * changed: another screen saved something newer. gone: it was deleted.
   * failed: trying again may help.
   */
  | { code: SaveProblem | "failed"; error: string };

type Send<T> = (request: T & SaveEnvelope, isLeaving: boolean) => Promise<SaveReply>;

const MAX_KNOWN_VERSIONS = 60;
/** After the last key, so that typing does not send every letter. */
const SAVE_AFTER_MS = 1_200;
const TRY_AGAIN_MS = 6_000;

/** Sends saves to one of our own addresses. */
export const sendTo =
  <T>(path: string): Send<T> =>
  async (request, isLeaving) => {
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        // Lets the last words arrive after the page is closed.
        keepalive: isLeaving,
      });
      return await response.json();
    } catch {
      return { code: "failed", error: "The connection was lost. Check it and try again." };
    }
  };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Checks the envelope of a save, on the server. */
export function readEnvelope(body: unknown): SaveEnvelope | null {
  if (!isObject(body)) return null;
  const { id, version, known, isNew, copyOf } = body;
  if (!isId(id) || !isId(version) || !Array.isArray(known) || !known.every(isId)) return null;
  if (known.length > MAX_KNOWN_VERSIONS) return null;
  return { id, version, known, isNew: isNew === true, copyOf: isId(copyOf) ? copyOf : null };
}

export type Saving =
  | { state: "idle" | "saving" | "saved" | "failed" }
  /** Saving again cannot help; the learner has to choose. */
  | { state: "stopped"; code: SaveProblem; error: string };

export class AutoSaver<T extends object> {
  id: string;
  private isNew: boolean;
  private known: string[];
  private copyOf: string | null = null;
  /** Null when everything is saved. */
  private unsaved: T | null = null;
  /** What the last failed save held. Trying the same text again must not look like a new save. */
  private failed: { text: T; version: string } | null = null;
  private sending: Promise<void> | null = null;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    /** `version` is null for something new. */
    { id, version }: { id: string; version: string | null },
    private readonly request: Send<T>,
    private readonly onChange: (saving: Saving) => void,
  ) {
    this.id = id;
    this.isNew = version === null;
    this.known = version === null ? [] : [version];
  }

  get hasUnsaved() {
    return this.unsaved !== null || this.sending !== null;
  }

  change(text: T) {
    this.unsaved = text;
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

  /** Goes on with what is on the screen as something of its own. */
  keepAsNew() {
    this.copyOf = this.id;
    this.id = newId();
    this.isNew = true;
    this.known = [];
    this.failed = null;
    this.stopped = false;
    void this.send();
  }

  private async send(isLeaving = false): Promise<void> {
    clearTimeout(this.timer);
    const text = this.unsaved;
    // One at a time, so that an older save never arrives after a newer one.
    if (!text || this.stopped || (this.sending && !isLeaving)) return;
    const version = this.failed?.text === text ? this.failed.version : newId();
    const { id, isNew, known, copyOf } = this;
    // The reply may get lost although the save arrived.
    if (!known.includes(version)) {
      this.known = [...known.slice(0, 1), ...known.slice(1).slice(2 - MAX_KNOWN_VERSIONS), version];
    }
    this.unsaved = null;
    this.onChange({ state: "saving" });
    const work = this.request({ ...text, id, isNew, known, version, copyOf }, isLeaving).then(
      (reply) => {
        if (this.sending === work) this.sending = null;
        if (id === this.id) this.finish(text, version, reply);
      },
    );
    this.sending = work;
    await work;
  }

  private finish(text: T, version: string, reply: SaveReply) {
    if ("ok" in reply) {
      this.isNew = false;
      this.failed = null;
      this.known = this.known.slice(Math.max(0, this.known.indexOf(version)));
      if (!this.unsaved) this.onChange({ state: "saved" });
      else if (!this.stopped && !this.sending) this.change(this.unsaved);
      return;
    }
    // Newer words take the place of the ones that did not arrive.
    this.unsaved ??= text;
    if (reply.code !== "failed") {
      this.stopped = true;
      this.onChange({ state: "stopped", code: reply.code, error: reply.error });
      return;
    }
    this.failed = { text, version };
    this.onChange({ state: "failed" });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.send(), TRY_AGAIN_MS);
  }
}
