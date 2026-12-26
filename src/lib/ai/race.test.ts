import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderError } from "./provider";
import { firstToAnswer, QUICK_BACKUP_MS } from "./race";

describe("trying several models", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Each attempt takes this long, or fails at once when it is an error. */
  function start(attempts: (number | Error)[], backupAfterMs?: number) {
    const signals: AbortSignal[] = [];
    const result = firstToAnswer(
      attempts.map((_, index) => `model ${index}`),
      (model, signal) => {
        const takes = attempts[signals.push(signal) - 1];
        return new Promise<string>((resolve, reject) => {
          if (typeof takes === "number") setTimeout(() => resolve(model), takes);
          else reject(takes);
        });
      },
      backupAfterMs,
    );
    return { result, signals };
  }

  it("asks only once when the first one is quick", async () => {
    const { result, signals } = start([1_000, 1_000], QUICK_BACKUP_MS);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await result).toBe("model 0");
    expect(signals).toHaveLength(1);
  });

  it("starts a backup beside a slow one, and stops the loser", async () => {
    const { result, signals } = start([9_000, 800, 800], QUICK_BACKUP_MS);
    await vi.advanceTimersByTimeAsync(QUICK_BACKUP_MS - 1);
    expect(signals).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(801);
    expect(await result).toBe("model 1");
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
  });

  it("is patient again after the first backup", async () => {
    const { result, signals } = start([9_000, 9_000, 100], QUICK_BACKUP_MS);
    await vi.advanceTimersByTimeAsync(QUICK_BACKUP_MS + 1_999);
    expect(signals).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(101);
    expect(await result).toBe("model 2");
  });

  it("waits longer for files, and does not wait after a failure", async () => {
    const slow = start([9_000, 100]);
    await vi.advanceTimersByTimeAsync(1_900);
    expect(slow.signals).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(await slow.result).toBe("model 1");
    const failed = start([new ProviderError("down", 503), 100]);
    await vi.advanceTimersByTimeAsync(101);
    expect(await failed.result).toBe("model 1");
  });
});
