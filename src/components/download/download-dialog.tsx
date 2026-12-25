"use client";

import { FileTextIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  previewFile,
  saveFile,
  type FileFormat,
  type FilePreview,
  type FileSource,
} from "@/lib/files/request";

const FORMATS = [
  { id: "pdf", label: "PDF", about: "To read or print" },
  { id: "word", label: "Word", about: "To make changes" },
] as const;

const BUTTONS: Record<FileFormat, string> = {
  pdf: "Download PDF",
  word: "Download Word file",
  csv: "Download cards",
};

const optionClass =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

type Props = {
  source: FileSource;
  /** Chosen already, when the learner asked for one in the chat. */
  format?: "pdf" | "word";
  /** Sends what the learner typed as a question after all. */
  onAskInstead?: () => void;
};

export function DownloadDialog({
  open,
  onOpenChange,
  ...props
}: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain text-base sm:max-w-lg">
        <DownloadForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function DownloadForm({ source, format: asked = "pdf", onAskInstead }: Props) {
  const id = useId();
  const isCards = source.type === "cards";
  const isQuiz = source.type === "quiz" || source.type === "guest-quiz";
  const [chosen, setChosen] = useState<"pdf" | "word">(asked);
  const format: FileFormat = isCards ? "csv" : chosen;
  const [answers, setAnswers] = useState(false);
  const [preview, setPreview] = useState<{ answers: boolean; file: FilePreview } | null>(null);
  const [state, setState] = useState<"idle" | "making" | "saved">("idle");
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  // PDF and Word files hold the same, so one preview does for both. A new source for the same
  // thing must not load it again.
  const wanted = JSON.stringify({ source, format: isCards ? "csv" : "pdf", answers });
  useEffect(() => {
    let current = true;
    void previewFile(JSON.parse(wanted)).then((result) => {
      if (!current) return;
      if ("error" in result) setError(result.error);
      else setPreview({ answers: JSON.parse(wanted).answers, file: result });
    });
    return () => {
      current = false;
    };
  }, [wanted, attempt]);

  const file = preview?.answers === answers ? preview.file : null;
  const name = file?.name.replace(/\.pdf$/, format === "word" ? ".docx" : ".pdf");

  async function download() {
    if (!name || state === "making") return;
    setState("making");
    setError(undefined);
    const result = await saveFile({ source, format, answers }, name);
    setError(result.error);
    setState(result.error ? "idle" : "saved");
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg leading-snug">
          {isCards ? "Download these cards" : "Download as a file"}
        </DialogTitle>
        <DialogDescription>
          {isCards
            ? "A table with the front and back of each card. It opens in Excel, Google Sheets and Anki."
            : "Downloads are free. They do not use your questions."}
        </DialogDescription>
      </DialogHeader>

      {!isCards && (
        <div role="radiogroup" aria-label="Type of file" className="grid grid-cols-2 gap-2">
          {FORMATS.map(({ id: value, label, about }) => (
            <label key={value} className={optionClass}>
              <input
                type="radio"
                name={`${id}-format`}
                checked={chosen === value}
                onChange={() => {
                  setChosen(value);
                  setState("idle");
                }}
                className="size-4 shrink-0 accent-brand-text outline-none"
              />
              <span>
                <span className="font-medium">{label}</span>
                <span className="block text-sm text-muted-foreground">{about}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      {isQuiz && (
        <label className={optionClass}>
          <input
            type="checkbox"
            checked={answers}
            onChange={(event) => {
              setAnswers(event.target.checked);
              setError(undefined);
              setState("idle");
            }}
            className="size-4 shrink-0 accent-brand-text outline-none"
          />
          <span>
            <span className="font-medium">Add the answers</span>
            <span className="block text-sm text-muted-foreground">On a page of their own</span>
          </span>
        </label>
      )}

      <section aria-label="Preview" aria-busy={!file && !error} className="flex flex-col gap-2">
        {file ? (
          <>
            <p className="flex items-start gap-2 text-sm font-medium wrap-anywhere">
              <FileTextIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {name}
            </p>
            <Preview file={file} />
            <p className="text-sm text-muted-foreground">
              {"svg" in file
                ? file.pages === 1
                  ? "1 page."
                  : `Page 1 of ${file.pages}.`
                : `${file.count} ${file.count === 1 ? "card" : "cards"}.`}
              {format === "word" && " Word may lay it out a little differently."}
            </p>
          </>
        ) : (
          !error && (
            <div className="grid h-40 animate-pulse place-items-center rounded-xl bg-muted text-sm text-muted-foreground">
              Getting your file ready…
            </div>
          )
        )}
      </section>

      <FormError>{error}</FormError>
      <div className="flex flex-col gap-2">
        {file || !error ? (
          <Button size="lg" disabled={!file} onClick={() => void download()}>
            {state === "making" ? "Making your file…" : BUTTONS[format]}
          </Button>
        ) : (
          <Button
            size="lg"
            onClick={() => {
              setError(undefined);
              setAttempt((count) => count + 1);
            }}
          >
            Try again
          </Button>
        )}
        {onAskInstead && (
          <Button variant="ghost" size="lg" onClick={onAskInstead}>
            Ask Sage instead
          </Button>
        )}
        <p role="status" className="text-center text-sm text-muted-foreground empty:hidden">
          {state === "saved" && "Done. Look in your downloads."}
        </p>
      </div>
    </>
  );
}

function Preview({ file }: { file: FilePreview }) {
  if ("svg" in file) {
    return (
      // An image, so nothing in it can run. A long page scrolls.
      <div
        tabIndex={0}
        role="group"
        aria-label="First page"
        className="max-h-48 overflow-y-auto sm:max-h-72 rounded-xl border bg-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(file.svg)}`}
          alt="How the first page will look"
          className="w-full"
        />
      </div>
    );
  }
  return (
    <table className="w-full table-fixed text-sm">
      <caption className="sr-only">The first cards</caption>
      <thead>
        <tr>
          <th className="border px-2 py-1 text-left font-medium">Front</th>
          <th className="border px-2 py-1 text-left font-medium">Back</th>
        </tr>
      </thead>
      <tbody>
        {file.cards.map(({ front, back }, index) => (
          <tr key={index}>
            <td className="border px-2 py-1 align-top wrap-anywhere">{front}</td>
            <td className="border px-2 py-1 align-top wrap-anywhere">{back}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
