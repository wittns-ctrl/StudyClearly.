"use client";

import { useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();
/** The visitor's own choice; null until they press the button. */
let chosen: boolean | null = null;

function subscribe(listener: () => void) {
  const query = window.matchMedia(REDUCED);
  listeners.add(listener);
  query.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    query.removeEventListener("change", listener);
  };
}

/** Whether the scenery moves. Off by default for people who ask their device for less motion. */
export function useWind() {
  return useSyncExternalStore(
    subscribe,
    () => chosen ?? !window.matchMedia(REDUCED).matches,
    () => false,
  );
}

export function setWind(blowing: boolean) {
  chosen = blowing;
  listeners.forEach((listener) => listener());
}
