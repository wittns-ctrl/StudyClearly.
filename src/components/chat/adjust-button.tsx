"use client";

import { SlidersHorizontalIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/form-message";
import { LevelField, StylesField } from "@/components/preference-fields";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Preferences } from "@/lib/preferences";

type SaveResult = { error?: string };

export function AdjustButton({
  preferences,
  onSave,
  description = "This changes answers in this chat only.",
}: {
  preferences: Preferences;
  onSave: (preferences: Preferences) => SaveResult | Promise<SaveResult>;
  description?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" size="lg" className="px-3.5 text-sm" />}>
        <SlidersHorizontalIcon aria-hidden />
        Adjust
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adjust answers</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so it always starts from the current choices. */}
        <AdjustForm preferences={preferences} onSave={onSave} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AdjustForm({
  preferences,
  onSave,
  onDone,
}: {
  preferences: Preferences;
  onSave: (preferences: Preferences) => SaveResult | Promise<SaveResult>;
  onDone: () => void;
}) {
  const [level, setLevel] = useState(preferences.educationLevel);
  const [styles, setStyles] = useState(preferences.learningStyles);
  const [error, setError] = useState<string>();

  async function save() {
    try {
      const result = await onSave({ educationLevel: level, learningStyles: styles });
      if (result.error) setError(result.error);
      else onDone();
    } catch (cause) {
      unstable_rethrow(cause);
      setError("Could not save your choices. Check your connection and try again.");
    }
  }

  return (
    <form action={save} className="flex flex-col gap-6">
      <LevelField legend="Education level" value={level} onChange={setLevel} />
      <StylesField legend="Learning styles (up to two)" value={styles} onChange={setStyles} />
      <FormError>{error}</FormError>
      <SubmitButton>Save</SubmitButton>
    </form>
  );
}
