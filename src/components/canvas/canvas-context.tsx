"use client";

import dynamic from "next/dynamic";
import { createContext, use, useState } from "react";
import type { CanvasLanguage, CodeError } from "@/lib/code-errors";

type Canvas = {
  open: (code: string, language: CanvasLanguage) => void;
};

const CanvasContext = createContext<Canvas | null>(null);

/** Opens the code canvas, or null where there is none. */
export function useCanvas() {
  return use(CanvasContext);
}

/** Hides "Open in canvas" inside, such as in a quiz. */
export function WithoutCanvas({ children }: { children: React.ReactNode }) {
  return <CanvasContext value={null}>{children}</CanvasContext>;
}

// The editor and runner load only when there is code to open.
const loadCanvas = () => import("./code-canvas");
const CodeCanvas = dynamic(() => loadCanvas().then((module) => module.CodeCanvas), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
      <p role="status" className="animate-pulse text-muted-foreground">
        Opening the code canvas…
      </p>
    </div>
  ),
});

/** Starts loading the canvas once the browser is idle, so it opens at once. */
export function preloadCanvas(language: CanvasLanguage) {
  const start = () => void loadCanvas().then((module) => module.preloadEditor(language));
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 3_000 });
  else setTimeout(start, 1_000);
}

/**
 * Lets code blocks inside open the code canvas. onExplain sends an error to the AI;
 * it resolves once the request is accepted, with an error message if it was not.
 */
export function CanvasProvider({
  children,
  onExplain,
  canExplain = true,
}: {
  children: React.ReactNode;
  onExplain?: (request: CodeError) => Promise<{ error?: string }>;
  /** False while an answer is being written. */
  canExplain?: boolean;
}) {
  const [opened, setOpened] = useState<{ code: string; language: CanvasLanguage; key: number }>();

  return (
    <CanvasContext
      value={{
        open: (code, language) =>
          setOpened((last) => ({ code, language, key: (last?.key ?? 0) + 1 })),
      }}
    >
      {children}
      {opened && (
        <CodeCanvas
          key={opened.key}
          code={opened.code}
          language={opened.language}
          onClose={() => setOpened(undefined)}
          onExplain={onExplain}
          canExplain={canExplain}
        />
      )}
    </CanvasContext>
  );
}
