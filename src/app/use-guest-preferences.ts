"use client";

import { useMemo, useSyncExternalStore } from "react";
import { NO_PREFERENCES, toPreferences, type Preferences } from "@/lib/preferences";

const KEY = "sage-preferences";
const listeners = new Set<() => void>();
// Used when the browser blocks storage, so choices still last until the page closes.
let fallback: string | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read() {
  try {
    return localStorage.getItem(KEY) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(preferences: Preferences) {
  fallback = JSON.stringify(preferences);
  try {
    localStorage.setItem(KEY, fallback);
  } catch {
    // Storage is full or blocked; the fallback above is used.
  }
  listeners.forEach((listener) => listener());
}

function parse(raw: string | null): Preferences {
  if (!raw) return NO_PREFERENCES;
  try {
    const stored = JSON.parse(raw);
    return toPreferences(stored?.educationLevel, stored?.learningStyles) ?? NO_PREFERENCES;
  } catch {
    return NO_PREFERENCES;
  }
}

/** A guest's level and styles, remembered in this browser only. */
export function useGuestPreferences() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const preferences = useMemo(() => parse(raw), [raw]);
  return [preferences, save] as const;
}
