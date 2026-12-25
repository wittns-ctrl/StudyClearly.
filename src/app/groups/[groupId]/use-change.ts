"use client";

import { useState, useTransition } from "react";
import type { GroupResult } from "../actions";

/** Runs an action, and keeps what went wrong. */
export function useChange() {
  const [error, setError] = useState<string>();
  const [isBusy, start] = useTransition();
  const run = (action: () => Promise<GroupResult>, onDone?: () => void) => {
    setError(undefined);
    start(async () => {
      const result = await action().catch((cause: unknown) => {
        // Other errors are how a redirect works.
        if (cause instanceof TypeError) {
          return { error: "The connection was lost. Check it and try again." };
        }
        throw cause;
      });
      // Nothing comes back when the action opens another page.
      setError(result?.error);
      if (result && !result.error) onDone?.();
    });
  };
  return { error, isBusy, run };
}
