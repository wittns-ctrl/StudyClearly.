"use client";

import { startTransition, useActionState, useState, type SubmitEvent } from "react";
import { FormError, Notice } from "@/components/form-message";
import { LevelField, StylesField } from "@/components/preference-fields";
import { Button } from "@/components/ui/button";
import type { Preferences } from "@/lib/preferences";
import { updatePreferences } from "./actions";

export function PreferencesForm({ educationLevel, learningStyles }: Preferences) {
  const [level, setLevel] = useState(educationLevel);
  const [styles, setStyles] = useState(learningStyles);
  const [state, submit, pending] = useActionState(updatePreferences, {});

  // Submitted by hand because <form action> resets the fields to their old values.
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => submit(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <LevelField legend="Education level" value={level} onChange={setLevel} />
      <StylesField
        legend="How you like things explained (up to two)"
        value={styles}
        onChange={setStyles}
      />
      <FormError>{state.error}</FormError>
      {state.saved && <Notice>Your choices are saved.</Notice>}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Please wait…" : "Save"}
      </Button>
    </form>
  );
}
