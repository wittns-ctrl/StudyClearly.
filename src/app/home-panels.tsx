"use client";

import { ArrowRightIcon, ChartSplineIcon, CodeXmlIcon, PaperclipIcon } from "lucide-react";
import { useId } from "react";
import { preloadCanvas, useCanvas } from "@/components/canvas/canvas-context";
import { CategoryTile } from "@/components/category-tile";
import { EXAMPLES } from "@/components/chat/chat-start";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import { CANVAS_LANGUAGES, type CanvasLanguage } from "@/lib/code-errors";

const CARD = "rounded-3xl bg-card p-5 shadow-soft sm:p-6";
const ROW =
  "group flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl text-left text-sm font-medium outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60";

/** What the code canvas opens with when there is no answer to take code from. */
const STARTER_CODE: Record<CanvasLanguage, string> = {
  python: 'name = "Sage"\nfor number in range(1, 4):\n    print(number, "Hello from", name)\n',
  javascript:
    'const name = "Sage";\nfor (let number = 1; number <= 3; number++) {\n  console.log(number, "Hello from", name);\n}\n',
  html: "<style>\n  h1 { color: seagreen; }\n</style>\n\n<h1>My page</h1>\n<p>Change this text, then press Run.</p>\n",
};

/** The subjects as one row under the question box. */
export function SubjectRow({
  value,
  onChange,
}: {
  value: CategoryId;
  onChange: (value: CategoryId) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="font-medium">Subject</legend>
      <p className="mb-3 text-sm text-muted-foreground">
        Sage keeps to the subject you choose. General answers any question.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {CATEGORIES.map(({ id, label }) => (
          <label
            key={id}
            className="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent bg-card p-2.5 text-sm leading-tight font-medium shadow-soft transition-colors hover:border-input has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:ring-3 has-focus-visible:ring-ring/60 xl:flex-col xl:justify-center xl:gap-2 xl:px-2 xl:py-3.5 xl:text-center"
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            <CategoryTile category={id} />
            <span className="grid min-w-0 xl:min-h-9 xl:place-items-center">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ExampleQuestions({
  category,
  onPick,
}: {
  category: CategoryId;
  onPick: (question: string) => void;
}) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">Try asking</h2>
      <ul className="mt-2 divide-y">
        {EXAMPLES[category].map((question) => (
          <li key={question} className="py-1">
            <button type="button" onClick={() => onPick(question)} className={ROW}>
              <span className="flex-1">{question}</span>
              <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-brand" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Things besides typing a question. Must be inside a CanvasProvider. */
export function StudyTools({ onAttach, onDraw }: { onAttach: () => void; onDraw: () => void }) {
  const canvas = useCanvas();
  return (
    <section className={CARD}>
      <h2 className="font-medium">Study tools</h2>
      <ul className="mt-2 divide-y">
        <li className="flex gap-3 py-3">
          <ToolIcon>
            <CodeXmlIcon />
          </ToolIcon>
          <div className="min-w-0 flex-1 text-sm">
            <h3 className="font-medium">Code canvas</h3>
            <p className="text-xs text-muted-foreground">Write and run code on your device</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CANVAS_LANGUAGES.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`Open the code canvas for ${label}`}
                  onPointerEnter={() => preloadCanvas(id)}
                  onClick={() => canvas?.open(STARTER_CODE[id], id)}
                  className="h-11 cursor-pointer rounded-full bg-muted px-3.5 text-sm font-medium outline-none hover:bg-border focus-visible:ring-3 focus-visible:ring-ring/60 md:h-9"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </li>
        <Tool
          icon={<PaperclipIcon />}
          title="Study from a file"
          text="Ask about it, or get a summary, quiz or cards"
          onClick={onAttach}
        />
        <Tool
          icon={<ChartSplineIcon />}
          title="Draw a graph"
          text="See a function and what it means"
          onClick={onDraw}
        />
      </ul>
    </section>
  );
}

function Tool({
  icon,
  title,
  text,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <li className="py-2 last:pb-0">
      <button type="button" onClick={onClick} className={ROW}>
        <ToolIcon>{icon}</ToolIcon>
        <span className="min-w-0 flex-1">
          <span className="block">{title}</span>
          <span className="block text-xs font-normal text-muted-foreground">{text}</span>
        </span>
        <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-brand" />
      </button>
    </li>
  );
}

function ToolIcon({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-text [&_svg]:size-5"
    >
      {children}
    </span>
  );
}
