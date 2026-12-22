"use client";

import { useId } from "react";
import { CategoryTile } from "@/components/category-tile";
import { CATEGORIES, type CategoryId } from "@/lib/categories";

export function CategoryField({
  value,
  onChange,
}: {
  value: CategoryId;
  onChange: (value: CategoryId) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">Subject</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        {CATEGORIES.map(({ id, label, hint }) => (
          <label
            key={id}
            className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent bg-card p-2.5 text-sm shadow-soft transition-colors hover:border-border has-checked:border-brand has-checked:ring-1 has-checked:ring-brand has-focus-visible:ring-3 has-focus-visible:ring-ring/60 sm:flex-col sm:items-start sm:p-4"
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            <CategoryTile category={id} className="sm:size-10" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="leading-tight font-medium">{label}</span>
              <span className="hidden text-xs text-muted-foreground sm:block">{hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
