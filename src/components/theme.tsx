"use client";

import { CheckIcon } from "lucide-react";
import { useServerInsertedHTML } from "next/navigation";
import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import {
  DEFAULT_THEME,
  THEME_KEY,
  THEME_SCRIPT,
  THEMES,
  toTheme,
  type ThemeId,
} from "@/lib/themes";

const listeners = new Set<() => void>();
// Used when the browser blocks storage, so a choice still lasts until the page closes.
let fallback: ThemeId = DEFAULT_THEME;

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(): ThemeId {
  try {
    return toTheme(localStorage.getItem(THEME_KEY) ?? fallback);
  } catch {
    return fallback;
  }
}

export function saveTheme(theme: ThemeId) {
  fallback = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is full or blocked; the fallback above is used.
  }
  listeners.forEach((listener) => listener());
}

/** The theme in use. */
export function useTheme() {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_THEME);
}

/**
 * Puts the theme script in <head>. It is added to the HTML rather than rendered, because browser
 * extensions add scripts there too, and React would mix them up and report an error.
 */
export function ThemeScript() {
  const isAdded = useRef(false);
  useServerInsertedHTML(() => {
    if (isAdded.current) return null;
    isAdded.current = true;
    return <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />;
  });
  return null;
}

/** Keeps the page in the chosen theme, also when it is changed in another tab. */
export function ThemeSync() {
  useEffect(() => {
    function apply() {
      const root = document.documentElement;
      root.dataset.theme = read();
      // The browser's own bar on phones matches the page.
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--background").trim());
    }
    apply();
    return subscribe(apply);
  }, []);
  return null;
}

/** Changes the colours at once. The choice stays in this browser. */
export function ThemePicker() {
  const id = useId();
  const current = useTheme();
  return (
    <fieldset>
      <legend className="sr-only">Colour theme</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {THEMES.map(({ id: theme, label }) => (
          <label
            key={theme}
            className="group flex cursor-pointer flex-col gap-2 rounded-2xl border bg-card p-2 text-sm font-medium has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={`${id}-theme`}
              value={theme}
              checked={current === theme}
              onChange={() => saveTheme(theme)}
              className="sr-only"
            />
            {/* A small page in the theme's own colours. */}
            <span
              aria-hidden
              data-theme={theme}
              className="flex h-14 items-end gap-1.5 rounded-xl border bg-background p-2"
            >
              <span className="h-full flex-1 rounded-md bg-card shadow-soft" />
              <span className="size-5 rounded-full bg-brand-soft" />
              <span className="size-5 rounded-full bg-primary" />
            </span>
            <span className="flex items-center justify-between px-1 pb-0.5">
              {label}
              <CheckIcon aria-hidden className="hidden size-4 group-has-checked:block" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
