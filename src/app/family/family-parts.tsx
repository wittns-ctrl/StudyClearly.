"use client";

import { startTransition, useActionState, useId, useState, type SubmitEvent } from "react";
import { CopyButton } from "@/components/chat/answer-parts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { LocalDate } from "@/components/local-date";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChange } from "@/components/use-change";
import { clearAfterSubmit } from "@/lib/clear-form";
import { findRelation, namePeople, RELATIONS } from "@/lib/family";
import { showCode } from "@/lib/group";
import { MAX_NAME_LENGTH } from "@/lib/shared-text";
import { acceptParentAction, endLinkAction, enterCodeAction, makeCodeAction } from "./actions";

/** Somebody typed the learner's code. */
export function ParentRequest({ id, relation }: { id: string; relation: string }) {
  const { error, isBusy, run } = useChange();
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <h2 className="font-medium">{namePeople([relation])} would like to see your progress</h2>
      <p className="text-sm text-muted-foreground">
        Say yes only if you gave them the code yourself. They then see the days you studied, your
        topics with their levels, and your badges.
      </p>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={isBusy} onClick={() => run(() => acceptParentAction(id))}>
          {isBusy ? "Please wait…" : "Yes, show them"}
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={isBusy}
          onClick={() => run(() => endLinkAction(id))}
        >
          No
        </Button>
      </div>
    </section>
  );
}

/** Somebody who sees the learner's progress. */
export function Parent({ id, relation }: { id: string; relation: string }) {
  const { error, isBusy, run } = useChange();
  const label = findRelation(relation)?.label ?? "Family";
  return (
    <li className="flex flex-col gap-2">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <span>{label}</span>
        <ConfirmDialog
          trigger={
            <Button
              variant="outline"
              size="lg"
              className="text-sm"
              disabled={isBusy}
              aria-label={`Stop showing: ${label}`}
            >
              {isBusy ? "Please wait…" : "Stop"}
            </Button>
          }
          title="Stop showing your progress?"
          description={`${namePeople([relation])} does not see your progress any more. To show it again, make a new code.`}
        >
          <DialogClose
            render={<Button variant="destructive" size="lg" />}
            onClick={() => run(() => endLinkAction(id))}
          >
            Stop showing it
          </DialogClose>
        </ConfirmDialog>
      </div>
      <FormError>{error}</FormError>
    </li>
  );
}

export function MakeCode({ isFirst }: { isFirst: boolean }) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col items-start gap-2">
      <FormError>{error}</FormError>
      <Button
        size="lg"
        variant={isFirst ? "default" : "outline"}
        disabled={isBusy}
        onClick={() => run(makeCodeAction)}
      >
        {isBusy ? "Please wait…" : isFirst ? "Make a code" : "Add another person"}
      </Button>
    </div>
  );
}

export function FamilyCode({
  code,
  until,
  siteUrl,
}: {
  code: string;
  until: string;
  siteUrl: string;
}) {
  const shown = showCode(code);
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4">
      <h3 className="text-sm font-medium">Your code</h3>
      <p className="text-3xl font-semibold tracking-wider">{shown}</p>
      <p className="text-sm">
        Give it only to your parent, or the adult who looks after you. They need their own free
        account. There they open Settings, then Family, and type it. It works once, until{" "}
        <LocalDate iso={until} />.
      </p>
      <div className="-ml-3">
        <CopyButton
          text={`My Sage code is ${shown}. Go to ${siteUrl}, log in or make a free account, then open Settings and Family, and type it.`}
          label="Copy a message for them"
        />
      </div>
    </div>
  );
}

/** For a parent. */
export function EnterCodeForm() {
  const id = useId();
  const [state, submit, isBusy] = useActionState(enterCodeAction, {});
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<string>("");

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => submit(formData));
    clearAfterSubmit(event);
    setRelation("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-code`}>Code from your child</Label>
        <Input
          id={`${id}-code`}
          name="code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          maxLength={20}
          placeholder="ABCD-2345"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          aria-describedby={`${id}-code-help`}
        />
        <p id={`${id}-code-help`} className="text-sm text-muted-foreground">
          Your child makes it in their own Sage account, under Settings, then Family.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Your child’s first name</Label>
        <Input
          id={`${id}-name`}
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          required
          aria-describedby={`${id}-name-help`}
        />
        <p id={`${id}-name-help`} className="text-sm text-muted-foreground">
          Only you see it.
        </p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Who are you?</legend>
        {RELATIONS.map((option) => (
          <label
            key={option.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="relation"
              value={option.id}
              checked={relation === option.id}
              onChange={() => setRelation(option.id)}
              required
              className="size-4 shrink-0 accent-brand-text outline-none"
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <FormError>{state.error}</FormError>
      <Button type="submit" size="lg" disabled={isBusy}>
        {isBusy ? "Please wait…" : "Ask my child"}
      </Button>
    </form>
  );
}

/** For a parent, on the page of one child. */
export function StopFollowing({ id, name, isAccepted }: StopProps) {
  const { error, isBusy, run } = useChange();
  return (
    <div className="flex flex-col gap-2">
      <FormError>{error}</FormError>
      <ConfirmDialog
        trigger={
          <Button variant="outline" size="lg" className="self-start text-sm" disabled={isBusy}>
            {isBusy ? "Please wait…" : isAccepted ? "Stop following" : "Take back my request"}
          </Button>
        }
        title={isAccepted ? `Stop following ${name}?` : "Take back your request?"}
        description="To connect again, you need a new code from your child."
      >
        <DialogClose
          render={<Button variant="destructive" size="lg" />}
          onClick={() => run(() => endLinkAction(id, true))}
        >
          {isAccepted ? "Stop following" : "Take it back"}
        </DialogClose>
      </ConfirmDialog>
    </div>
  );
}
type StopProps = { id: string; name: string; isAccepted: boolean };
