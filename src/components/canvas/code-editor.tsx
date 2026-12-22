"use client";

import type { EditorView } from "codemirror";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { CanvasLanguage } from "@/lib/code-errors";

const loaded = new Map<CanvasLanguage, ReturnType<typeof load>>();

/** Downloads the editor for a language once. */
export function loadEditor(language: CanvasLanguage) {
  let modules = loaded.get(language);
  if (!modules) {
    modules = load(language);
    loaded.set(language, modules);
    // Try again next time if the connection failed.
    modules.catch(() => loaded.delete(language));
  }
  return modules;
}

function load(language: CanvasLanguage) {
  return Promise.all([
    import("codemirror"),
    import("@codemirror/view"),
    import("@codemirror/state"),
    language === "python"
      ? import("@codemirror/lang-python").then((module) => module.python())
      : language === "javascript"
        ? import("@codemirror/lang-javascript").then((module) => module.javascript())
        : import("@codemirror/lang-html").then((module) => module.html()),
    import("@codemirror/theme-one-dark"),
  ]);
}

/** A code editor with colours, line numbers and auto-indent. Ctrl+Enter runs the code. */
export function CodeEditor({
  code,
  language,
  label,
  onChange,
  onRun,
}: {
  code: string;
  language: CanvasLanguage;
  label: string;
  onChange: (code: string) => void;
  onRun: () => void;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);
  const change = useEffectEvent(onChange);
  const run = useEffectEvent(onRun);
  // The editor starts from the code it was given and then keeps its own text.
  const [initial] = useState(code);

  useEffect(() => {
    let view: EditorView | undefined;
    let isCancelled = false;
    void (async () => {
      const [{ EditorView, basicSetup }, { keymap }, { Prec }, languageSupport, { oneDark }] =
        await loadEditor(language);
      if (isCancelled || !parent.current) return;
      const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      view = new EditorView({
        doc: initial,
        parent: parent.current,
        extensions: [
          basicSetup,
          languageSupport,
          ...(isDark ? [oneDark] : []),
          Prec.highest(
            keymap.of([
              {
                key: "Mod-Enter",
                run: () => {
                  run();
                  return true;
                },
              },
            ]),
          ),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) change(update.state.doc.toString());
          }),
          EditorView.contentAttributes.of({ "aria-label": label }),
          EditorView.theme({
            "&": { height: "100%", fontSize: "16px" },
            ".cm-scroller": { fontFamily: "var(--font-mono), monospace", lineHeight: "1.5" },
          }),
        ],
      });
      setIsReady(true);
    })();
    return () => {
      isCancelled = true;
      view?.destroy();
    };
  }, [initial, language, label]);

  return (
    <div className="relative min-h-0 flex-1">
      {!isReady && (
        <p className="absolute inset-0 animate-pulse p-3 text-sm text-muted-foreground">
          Loading the editor…
        </p>
      )}
      <div ref={parent} className="h-full" />
    </div>
  );
}
