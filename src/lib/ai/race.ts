import "server-only";
import { ProviderError } from "./provider";

const NEXT_ATTEMPT_MS = 2_000;
/**
 * For short texts, when a learner is waiting. They usually take about a second, but one in four
 * took two or more (December 2026). Sooner would mostly double requests that are doing fine.
 */
export const QUICK_BACKUP_MS = 1_200;
const RATE_LIMIT_DELAY_MS = 1_100; // Mistral's free plan allows about 1 request a second.

/**
 * Tries the models in order and returns the first result. When one is slow, the
 * next starts beside it, because free services often stall on a single request.
 * `backupAfterMs` is how long the first one gets alone.
 */
export function firstToAnswer<T>(
  models: string[],
  run: (model: string, signal: AbortSignal) => Promise<T>,
  backupAfterMs = NEXT_ATTEMPT_MS,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const running = new Set<AbortController>();
    let waiting = models;
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    let patience = backupAfterMs;

    const settle = (winner: AbortController | null, finish: () => void) => {
      settled = true;
      clearTimeout(timer);
      for (const attempt of running) if (attempt !== winner) attempt.abort();
      finish();
    };

    const startNext = () => {
      clearTimeout(timer);
      const [model, ...others] = waiting;
      waiting = others;
      const attempt = new AbortController();
      running.add(attempt);
      if (waiting.length > 0) timer = setTimeout(startNext, patience);
      patience = NEXT_ATTEMPT_MS;

      run(model, attempt.signal).then(
        (result) => {
          if (settled) attempt.abort();
          else settle(attempt, () => resolve(result));
        },
        (error) => {
          if (settled) return;
          running.delete(attempt);
          if (!(error instanceof ProviderError)) return settle(null, () => reject(error));
          console.warn("AI attempt failed:", error.message);
          let delay = 0;
          if (error.status === 429) {
            // Limits are per model, so leave this one until last.
            const isSame = (other: string) => other === model;
            waiting = [...waiting.filter((other) => !isSame(other)), ...waiting.filter(isSame)];
            if (waiting[0] === model) delay = RATE_LIMIT_DELAY_MS;
          }
          if (waiting.length > 0) {
            clearTimeout(timer);
            timer = setTimeout(startNext, delay);
          } else if (running.size === 0) {
            settle(null, () => reject(error));
          }
        },
      );
    };

    startNext();
  });
}
