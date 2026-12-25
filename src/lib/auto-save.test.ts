import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AutoSaver,
  readEnvelope,
  type SaveEnvelope,
  type SaveReply,
  type Saving,
} from "./auto-save";

describe("saving while writing", () => {
  const note = (content: string) => ({ content });
  let sent: (SaveEnvelope & { content: string })[];
  let replies: SaveReply[];
  let states: Saving[];
  let slow: (() => void) | null;
  const start = (version: string | null = null) =>
    new AutoSaver<{ content: string }>(
      { id: "note", version },
      async (request) => {
        sent.push(request);
        if (slow) await new Promise<void>((resolve) => (slow = resolve));
        return replies.shift() ?? { ok: true };
      },
      (saving) => states.push(saving),
    );
  const LOST = { code: "failed", error: "" } as const;

  beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    replies = [];
    states = [];
    slow = null;
  });
  afterEach(() => vi.useRealTimers());

  it("waits for a pause in the typing", async () => {
    const saver = start();
    saver.change(note("a"));
    await vi.advanceTimersByTimeAsync(800);
    saver.change(note("ab"));
    await vi.advanceTimersByTimeAsync(800);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(800);
    expect(sent.map(({ content }) => content)).toEqual(["ab"]);
    expect(sent[0]).toMatchObject({ isNew: true, known: [] });
    expect(saver.hasUnsaved).toBe(false);
    expect(states.at(-1)).toEqual({ state: "saved" });
  });

  it("knows its own version after a save", async () => {
    const saver = start("v0");
    saver.change(note("a"));
    await saver.flush();
    saver.change(note("b"));
    await saver.flush();
    expect(sent[0]).toMatchObject({ isNew: false, known: ["v0"] });
    expect(sent[1].known).toEqual([sent[0].version]);
  });

  it("tries again by itself, with the same version for the same words", async () => {
    replies = [LOST, LOST];
    const saver = start();
    saver.change(note("a"));
    expect(await saver.flush()).toBe(false);
    expect(states.at(-1)).toEqual({ state: "failed" });
    await vi.advanceTimersByTimeAsync(6_000);
    expect(sent[1].version).toBe(sent[0].version);
    saver.change(note("ab"));
    expect(await saver.flush()).toBe(true);
    // Either of the lost saves may have arrived.
    expect(sent[2]).toMatchObject({ isNew: true, known: [sent[0].version] });
  });

  it("never sends two at once, and saves what was typed meanwhile", async () => {
    slow = () => {};
    const saver = start();
    saver.change(note("a"));
    await vi.advanceTimersByTimeAsync(1_200);
    saver.change(note("ab"));
    await vi.advanceTimersByTimeAsync(1_200);
    expect(sent).toHaveLength(1);
    const done = slow;
    slow = null;
    done();
    expect(await saver.flush()).toBe(true);
    expect(sent.map(({ content }) => content)).toEqual(["a", "ab"]);
    expect(sent[1].known).toEqual([sent[0].version]);
  });

  it("does not wait when the page is closed", async () => {
    slow = () => {};
    const saver = start("v0");
    saver.change(note("a"));
    void saver.flush();
    saver.change(note("ab"));
    saver.leave();
    expect(sent.map(({ content }) => content)).toEqual(["a", "ab"]);
    expect(sent[1].known).toEqual(["v0", sent[0].version]);
  });

  it("stops when the note was changed elsewhere, and can keep the words", async () => {
    replies = [{ code: "changed", error: "Changed" }];
    const saver = start("v0");
    saver.change(note("mine"));
    expect(await saver.flush()).toBe(false);
    expect(states.at(-1)).toMatchObject({ state: "stopped", code: "changed" });
    saver.change(note("mine too"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toHaveLength(1);
    saver.keepAsNew();
    expect(await saver.flush()).toBe(true);
    expect(sent[1]).toMatchObject({
      isNew: true,
      known: [],
      content: "mine too",
      copyOf: "note",
    });
    expect(sent[1].id).not.toBe("note");
  });

  it("remembers only so many versions while offline", async () => {
    replies = Array.from({ length: 80 }, () => LOST);
    const saver = start("v0");
    for (let count = 0; count < 80; count += 1) {
      saver.change(note(`${count}`));
      await saver.flush();
    }
    const last = sent.at(-1)!;
    expect(last.known).toHaveLength(60);
    expect(last.known[0]).toBe("v0");
    expect(last.known.at(-1)).toBe(sent.at(-2)!.version);
  });
});

describe("reading a save on the server", () => {
  const id = "7d444840-9dc0-41d1-b245-5ffdce74fad2";
  const save = { id, version: id, known: [id], isNew: true, copyOf: null };
  it("checks every part", () => {
    expect(readEnvelope(save)).toEqual(save);
    expect(readEnvelope({ ...save, copyOf: "x", isNew: 1 })).toEqual({ ...save, isNew: false });
    expect(readEnvelope({ ...save, id: "1" })).toBeNull();
    expect(readEnvelope({ ...save, known: ["1"] })).toBeNull();
    expect(readEnvelope({ ...save, known: Array(61).fill(id) })).toBeNull();
    expect(readEnvelope(null)).toBeNull();
  });
});
