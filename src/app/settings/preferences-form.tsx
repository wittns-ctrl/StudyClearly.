"use client";

import { startTransition, useActionState, useState, type SubmitEvent } from "react";
import { FormError } from "@/components/form-message";
import { LevelField, StylesField } from "@/components/preference-fields";
import { Button } from "@/components/ui/button";
import type { Preferences } from "@/lib/preferences";
import { updatePreferences, type SettingsState } from "./actions";

const toKey = (level: unknown, styles: unknown[]) => JSON.stringify([level, [...styles].sort()]);

export function PreferencesForm({ educationLevel, learningStyles }: Preferences) {
  const [level, setLevel] = useState(educationLevel);
  const [styles, setStyles] = useState(learningStyles);
  const [saved, setSaved] = useState(() => toKey(educationLevel, learningStyles));
  const [state, submit, pending] = useActionState(
    async (previous: SettingsState, formData: FormData) => {
      const result = await updatePreferences(previous, formData);
      if (result.saved) {
        setSaved(toKey(formData.get("educationLevel"), formData.getAll("learningStyles")));
      }
      return result;
    },
    {},
  );
  const isChanged = toKey(level, styles) !== saved;

  // Submitted by hand because <form action> resets the fields to their old values.
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isChanged || pending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => submit(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <LevelField legend="Education level" value={level} onChange={setLevel} isWide />
      <StylesField
        legend="How you like things explained (up to two)"
        value={styles}
        onChange={setStyles}
        isWide
      />
      <FormError>{state.error}</FormError>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t pt-5">
        <p role="status" className="text-sm text-muted-foreground">
          {pending ? "" : isChanged ? "Not saved yet" : state.saved ? "Your choices are saved" : ""}
        </p>
        <Button type="submit" size="lg" disabled={pending || !isChanged}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
