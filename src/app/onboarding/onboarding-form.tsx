"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { FormError } from "@/components/form-message";
import { LevelField, StylesField } from "@/components/preference-fields";
import { Button } from "@/components/ui/button";
import type { EducationLevel, LearningStyle } from "@/lib/preferences";
import { finishOnboarding } from "./actions";

export function OnboardingForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [level, setLevel] = useState<EducationLevel | null>(null);
  const [styles, setStyles] = useState<LearningStyle[]>([]);
  const [state, submit, pending] = useActionState(finishOnboarding, {});

  function finish(chosenStyles: LearningStyle[]) {
    const formData = new FormData();
    if (level) formData.set("educationLevel", level);
    for (const style of chosenStyles) formData.append("learningStyles", style);
    startTransition(() => submit(formData));
  }

  function skipLevel() {
    setLevel(null);
    setStep(2);
  }

  // Moves the keyboard to the new step, because the button that was pressed is gone.
  const form = useRef<HTMLFormElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    form.current?.querySelector<HTMLInputElement>("input:checked, input")?.focus();
  }, [step]);

  // A form, so that Enter presses Continue or Finish.
  function next(event: React.FormEvent) {
    event.preventDefault();
    if (step === 1) setStep(2);
    else if (!pending) {
      finish(styles);
      setStyles([]);
    }
  }

  return (
    <form ref={form} onSubmit={next} className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Step {step} of 2</p>
        <h1 className="text-xl font-semibold">Make answers fit you</h1>
        <p className="text-sm text-muted-foreground">You can change this later in Settings.</p>
      </div>

      {step === 1 ? (
        <>
          <LevelField legend="What is your education level?" value={level} onChange={setLevel} />
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" disabled={!level}>
              Continue
            </Button>
            <Button type="button" size="lg" variant="ghost" onClick={skipLevel}>
              Skip
            </Button>
          </div>
        </>
      ) : (
        <>
          <StylesField
            legend="How do you like things explained? Pick one or two."
            value={styles}
            onChange={setStyles}
          />
          <FormError>{state.error}</FormError>
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" disabled={pending || styles.length === 0}>
              {pending ? "Please wait…" : "Finish"}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="ghost"
              disabled={pending}
              onClick={() => finish([])}
            >
              Skip
            </Button>
            <Button
              type="button"
              size="lg"
              variant="ghost"
              disabled={pending}
              onClick={() => setStep(1)}
            >
              Back
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
