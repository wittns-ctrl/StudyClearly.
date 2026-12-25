"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { AGE_GROUPS, findAgeGroup, type AgeGroup } from "@/lib/age";
import { chooseAge } from "./actions";

/** Says nothing about what each answer leads to, so that nobody is tempted to choose another. */
export function AgeForm() {
  const name = useId();
  const [age, setAge] = useState<AgeGroup | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [isSaving, startSaving] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const wasAsking = useRef(false);

  // The button that was pressed is gone.
  useEffect(() => {
    if (wasAsking.current !== isAsking) heading.current?.focus();
    wasAsking.current = isAsking;
  }, [isAsking]);

  function save() {
    if (!age) return;
    setError(undefined);
    startSaving(async () => {
      const result = await chooseAge(age).catch((cause: unknown) => {
        if (cause instanceof TypeError) return { error: "The connection was lost. Try again." };
        throw cause;
      });
      setError(result?.error);
    });
  }

  if (isAsking) {
    return (
      <>
        <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
          You are {findAgeGroup(age)?.label.toLowerCase()}. Is that right?
        </h1>
        <p className="text-muted-foreground">You cannot change this yourself for a year.</p>
        <FormError>{error}</FormError>
        <div className="flex flex-col gap-2">
          <Button size="lg" disabled={isSaving} onClick={save}>
            {isSaving ? "Please wait…" : "Yes, that is right"}
          </Button>
          <Button
            size="lg"
            variant="outline"
            disabled={isSaving}
            onClick={() => setIsAsking(false)}
          >
            Go back
          </Button>
        </div>
      </>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (age) setIsAsking(true);
      }}
    >
      <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        How old are you?
      </h1>
      <p className="text-muted-foreground">
        We keep only this age group, never your birthday. Other learners cannot see it.
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Your age group</legend>
        {AGE_GROUPS.map(({ id, label }) => (
          <label
            key={id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              checked={age === id}
              onChange={() => setAge(id)}
              className="size-4 shrink-0 accent-brand-text outline-none"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <Button type="submit" size="lg" disabled={!age}>
        Continue
      </Button>
    </form>
  );
}
