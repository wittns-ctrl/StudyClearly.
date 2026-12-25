"use client";

import { Tabs } from "@base-ui/react/tabs";
import { useState } from "react";
import { FormError } from "@/components/form-message";
import { LocalDate } from "@/components/local-date";
import { useChange } from "@/components/use-change";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ITEM_KINDS, type ItemKind } from "@/lib/group";
import { newId } from "@/lib/quiz-client";
import { shareAction } from "../../actions";

export type Choice = { id: string; title: string; date?: string; about?: string };

const TABS = [
  {
    kind: "quiz",
    label: "Quizzes",
    none: "You have no quizzes yet. Tap “Quiz me” under an answer.",
  },
  {
    kind: "cards",
    label: "Cards",
    none: "You have no flashcards yet. Make some at the end of a chat.",
  },
  { kind: "note", label: "Notes", none: "You have no notes yet. Write one on the Notes page." },
] as const;

export function ShareList({
  groupId,
  myName,
  choices,
}: {
  groupId: string;
  myName: string;
  choices: Record<ItemKind, Choice[]>;
}) {
  const [chosen, setChosen] = useState<{ kind: ItemKind; choice: Choice; id: string } | null>(null);
  const { error, isBusy, run } = useChange();
  return (
    <>
      <Tabs.Root defaultValue={TABS.find(({ kind }) => choices[kind].length > 0)?.kind ?? "quiz"}>
        <Tabs.List
          aria-label="What to share"
          className="mb-2 grid grid-cols-3 gap-1 rounded-full border p-1"
        >
          {TABS.map(({ kind, label }) => (
            <Tabs.Tab
              key={kind}
              value={kind}
              className="h-11 cursor-pointer rounded-full text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-brand-soft data-active:text-brand-text"
            >
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {TABS.map(({ kind, none }) => (
          <Tabs.Panel key={kind} value={kind} className="outline-none">
            {choices[kind].length === 0 ? (
              <p className="py-4 text-muted-foreground">{none}</p>
            ) : (
              <ul className="divide-y">
                {choices[kind].map((choice) => (
                  <li key={choice.id}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      // Kept while trying again, so that a lost reply does not share it twice.
                      onClick={() => setChosen({ kind, choice, id: newId() })}
                      className="flex min-h-14 w-full cursor-pointer flex-col justify-center gap-0.5 rounded-xl py-2.5 text-left outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                    >
                      <span className="font-medium wrap-anywhere">{choice.title}</span>
                      <span className="text-sm text-muted-foreground">
                        {choice.date ? <LocalDate iso={choice.date} /> : choice.about}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Tabs.Panel>
        ))}
      </Tabs.Root>
      <Dialog
        open={chosen !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen && !isBusy) setChosen(null);
        }}
      >
        {chosen && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="wrap-anywhere">Share “{chosen.choice.title}”?</DialogTitle>
              <DialogDescription>
                Everyone in the group gets to see a copy of this{" "}
                {ITEM_KINDS[chosen.kind].toLowerCase()}, with your name, {myName}.
                {chosen.kind === "quiz" && " They do not see your answers or your score."} Sage
                checks first that it is safe to share.
              </DialogDescription>
            </DialogHeader>
            <FormError>{error}</FormError>
            <div className="flex flex-col gap-2">
              <Button
                size="lg"
                disabled={isBusy}
                onClick={() =>
                  run(() => shareAction(groupId, chosen.id, chosen.kind, chosen.choice.id))
                }
              >
                {isBusy ? "Checking…" : "Share"}
              </Button>
              <DialogClose render={<Button variant="outline" size="lg" disabled={isBusy} />}>
                Cancel
              </DialogClose>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
