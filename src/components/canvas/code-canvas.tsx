"use client";

import { PlayIcon, RotateCcwIcon, SparklesIcon, SquareIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { CANVAS_LANGUAGES, type CanvasLanguage, type CodeError } from "@/lib/code-errors";
import { cn } from "@/lib/utils";
import { CodeEditor, loadEditor } from "./code-editor";
import { HtmlPreview } from "./html-preview";
import { MAX_OUTPUT_LENGTH, NOT_CODE_PROBLEMS, Runner } from "./runner";

type Line = { text: string; stream: "stdout" | "stderr" };
type Run =
  { state: "idle" } | { state: "running"; status?: string } | { state: "done"; error?: string };

/** Loads the editor in the background, so the code shows as soon as the canvas opens. */
export function preloadEditor(language: CanvasLanguage) {
  void loadEditor(language);
}

// Edits are kept while the page is open, by the code they started from.
const edits = new Map<string, string>();

/** Edits and runs code from an answer, on the learner's own device. */
export function CodeCanvas({
  code: original,
  language,
  onClose,
  onExplain,
  canExplain,
}: {
  code: string;
  language: CanvasLanguage;
  onClose: () => void;
  onExplain?: (request: CodeError) => Promise<{ error?: string }>;
  canExplain: boolean;
}) {
  const id = useId();
  const [code, setCode] = useState(() => edits.get(original) ?? original);
  const [editorKey, setEditorKey] = useState(0);
  const [input, setInput] = useState("");
  const [tab, setTab] = useState<"code" | "output">("code");
  const [lines, setLines] = useState<Line[]>([]);
  const [run, setRun] = useState<Run>({ state: "idle" });
  const [preview, setPreview] = useState<{ html: string; key: number } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string>();
  const runner = useRef<Runner>(null);
  const htmlError = useRef(false);
  const label = CANVAS_LANGUAGES.find(({ id }) => id === language)?.label;
  const isHtml = language === "html";
  const asksForInput =
    language === "python" ? /\binput\s*\(/.test(code) : /\bprompt\s*\(/.test(code);

  useEffect(() => {
    const current = new Runner();
    runner.current = current;
    return () => current.dispose();
  }, []);

  function edit(next: string) {
    setCode(next);
    edits.set(original, next);
  }

  function start() {
    setLines([]);
    setExplainError(undefined);
    setTab("output");
    if (isHtml) {
      htmlError.current = false;
      setRun({ state: "done" });
      setPreview((last) => ({ html: code, key: (last?.key ?? 0) + 1 }));
      return;
    }
    setRun({ state: "running" });
    runner.current?.run(language, code, input, {
      output: (text, stream) =>
        setLines((current) => {
          const last = current.at(-1);
          // Join text from the same stream, so the list stays short.
          return last?.stream === stream
            ? [...current.slice(0, -1), { stream, text: last.text + text }]
            : [...current, { stream, text }];
        }),
      status: (text) => setRun({ state: "running", status: text }),
      done: (error) => setRun({ state: "done", error }),
    });
  }

  function stop() {
    if (isHtml) {
      setPreview(null);
      setRun({ state: "idle" });
    } else {
      runner.current?.stop();
    }
  }

  async function explain(error: string) {
    if (!onExplain) return;
    setExplaining(true);
    setExplainError(undefined);
    const result = await onExplain({ language, code, error }).catch(() => ({
      error: "Could not send your error. Check your connection and try again.",
    }));
    setExplaining(false);
    if (result.error) setExplainError(result.error);
    else onClose();
  }

  const isRunning = run.state === "running";
  const error = run.state === "done" ? run.error : undefined;
  // Stopping by hand or a failed download is not a problem with the code.
  const isCodeProblem = error !== undefined && !NOT_CODE_PROBLEMS.includes(error);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        onKeyDown={(event) => {
          // The editor handles this itself, and then marks the event as used.
          if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
          if (event.defaultPrevented || event.repeat || isRunning) return;
          // Keys pressed in the Reset question arrive here too.
          if (!event.currentTarget.contains(event.target as Node)) return;
          event.preventDefault();
          start();
        }}
        className="inset-0 top-0 left-0 flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 ring-0 sm:max-w-none"
      >
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base font-semibold">Code canvas</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {label} · runs on your device
            </DialogDescription>
          </div>
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Close the code canvas"
            onClick={onClose}
          >
            <XIcon aria-hidden />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2">
          {isRunning ? (
            <Button size="lg" variant="destructive" onClick={stop}>
              <SquareIcon aria-hidden />
              Stop
            </Button>
          ) : (
            <Button size="lg" onClick={start} aria-keyshortcuts="Control+Enter">
              <PlayIcon aria-hidden />
              Run
            </Button>
          )}
          {/* A page keeps running scripts while it shows, so it can be stopped too. */}
          {isHtml && preview && (
            <Button size="lg" variant="outline" onClick={stop}>
              <SquareIcon aria-hidden />
              Stop
            </Button>
          )}
          <ConfirmDialog
            trigger={
              <Button size="lg" variant="ghost" disabled={code === original}>
                <RotateCcwIcon aria-hidden />
                Reset
              </Button>
            }
            title="Reset your code?"
            description="Your changes will be lost, and the code goes back to how it started."
            cancelLabel="Keep my changes"
          >
            <DialogClose
              render={<Button size="lg" variant="destructive" />}
              onClick={() => {
                edit(original);
                setEditorKey((key) => key + 1);
              }}
            >
              Reset code
            </DialogClose>
          </ConfirmDialog>
          <p className="ml-auto hidden text-xs text-muted-foreground pointer-fine:md:block">
            Ctrl + Enter runs the code
          </p>
        </div>

        {/* On phones the code and output take turns; on wider screens both show. */}
        <div
          className="grid grid-cols-2 gap-1 border-b p-1 lg:hidden"
          role="group"
          aria-label="Show"
        >
          {(["code", "output"] as const).map((name) => (
            <Button
              key={name}
              size="lg"
              variant={tab === name ? "secondary" : "ghost"}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name === "code" ? "Code" : "Output"}
            </Button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 lg:grid-cols-2 lg:divide-x">
          <div className={cn("min-h-0 flex-col", tab === "code" ? "flex" : "hidden lg:flex")}>
            <CodeEditor
              key={editorKey}
              code={code}
              language={language}
              label={`${label} code`}
              onChange={edit}
              onRun={start}
            />
          </div>

          <div
            className={cn(
              "min-h-0 flex-col gap-3 overflow-y-auto p-3",
              tab === "output" ? "flex" : "hidden lg:flex",
            )}
          >
            {!isHtml && asksForInput && (
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-input`} className="text-sm font-medium">
                  Input
                </label>
                <p id={`${id}-input-hint`} className="text-xs text-muted-foreground">
                  Type one answer per line for {language === "python" ? "input()" : "prompt()"},
                  then press Run.
                </p>
                <Textarea
                  id={`${id}-input`}
                  aria-describedby={`${id}-input-hint`}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  className="min-h-20 font-mono"
                />
              </div>
            )}

            {isHtml && preview && (
              <HtmlPreview
                key={preview.key}
                html={preview.html}
                onOutput={(text, stream) => setLines((current) => [...current, { text, stream }])}
                onError={(text) => {
                  // The first error can be explained; any later ones are listed with the output.
                  if (htmlError.current) {
                    setLines((current) => [...current, { text: `${text}\n`, stream: "stderr" }]);
                  } else {
                    htmlError.current = true;
                    setRun({ state: "done", error: text });
                  }
                }}
              />
            )}

            <section aria-label="Output" className="flex flex-col gap-2">
              <p role="status" className="text-sm text-muted-foreground">
                {isRunning
                  ? (run.status ?? "Running…")
                  : run.state === "done" && !isHtml
                    ? error
                      ? isCodeProblem
                        ? "The program stopped with an error."
                        : ""
                      : "Finished."
                    : run.state === "idle" && !preview
                      ? isHtml
                        ? "Press Run to see your page."
                        : "Press Run to see what your code prints."
                      : ""}
              </p>
              {lines.length > 0 && (
                <pre
                  tabIndex={0}
                  className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-sm whitespace-pre-wrap"
                >
                  {lines.map((line, index) => (
                    <span
                      key={index}
                      className={line.stream === "stderr" ? "text-destructive" : undefined}
                    >
                      {line.text}
                    </span>
                  ))}
                </pre>
              )}
              {error && (
                <pre
                  role="alert"
                  className="overflow-x-auto rounded-lg border border-destructive/40 bg-destructive/5 p-3 font-mono text-sm whitespace-pre-wrap text-destructive"
                >
                  {error}
                </pre>
              )}
              {isCodeProblem && onExplain && (
                <div className="flex flex-col items-start gap-1">
                  <Button
                    size="lg"
                    disabled={explaining || !canExplain}
                    onClick={() => explain(error)}
                  >
                    <SparklesIcon aria-hidden />
                    {explaining ? "Sending…" : "Explain my error"}
                  </Button>
                  <FormError>{explainError}</FormError>
                </div>
              )}
              {lines.reduce((total, line) => total + line.text.length, 0) >= MAX_OUTPUT_LENGTH && (
                <p className="text-sm text-muted-foreground">
                  Only the start of the output is shown.
                </p>
              )}
            </section>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
