"use client";

import { useId } from "react";
import { EDUCATION_LEVELS, LEARNING_STYLES, MAX_LEARNING_STYLES } from "@/lib/preferences";
import type { EducationLevel, LearningStyle } from "@/lib/preferences";
import { cn } from "@/lib/utils";

const optionClass =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2 text-base has-checked:border-brand has-checked:bg-brand-soft has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50";
const inputClass = "size-4 shrink-0 accent-brand-text outline-none";

export function HintsField({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <label className={optionClass}>
      <input
        type="checkbox"
        name="hintsFirst"
        checked={value}
        aria-describedby={id}
        onChange={() => onChange(!value)}
        className={inputClass}
      />
      <span className="flex flex-col">
        Hints first
        <span id={id} className="text-sm text-muted-foreground">
          Get a hint to try alone. You can always ask for the answer.
        </span>
      </span>
    </label>
  );
}

export function LevelField({
  legend,
  value,
  onChange,
  isWide = false,
}: {
  legend: string;
  /** Two columns, where there is room. */
  isWide?: boolean;
  value: EducationLevel | null;
  onChange: (value: EducationLevel) => void;
}) {
  return (
    <fieldset className={cn("grid gap-2", isWide && "sm:grid-cols-2")}>
      <legend className="mb-3 font-medium">{legend}</legend>
      {EDUCATION_LEVELS.map(({ id, label }) => (
        <label key={id} className={optionClass}>
          <input
            type="radio"
            name="educationLevel"
            value={id}
            checked={value === id}
            onChange={() => onChange(id)}
            className={inputClass}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

export function StylesField({
  legend,
  value,
  onChange,
  isWide = false,
}: {
  legend: string;
  /** Two columns, where there is room. */
  isWide?: boolean;
  value: LearningStyle[];
  onChange: (value: LearningStyle[]) => void;
}) {
  const full = value.length >= MAX_LEARNING_STYLES;
  return (
    <fieldset className={cn("grid gap-2", isWide && "sm:grid-cols-2")}>
      <legend className="mb-3 font-medium">{legend}</legend>
      {LEARNING_STYLES.map(({ id, label }) => {
        const checked = value.includes(id);
        return (
          <label key={id} className={optionClass}>
            <input
              type="checkbox"
              name="learningStyles"
              value={id}
              checked={checked}
              disabled={full && !checked}
              onChange={() =>
                onChange(checked ? value.filter((style) => style !== id) : [...value, id])
              }
              className={inputClass}
            />
            {label}
          </label>
        );
      })}
    </fieldset>
  );
}
