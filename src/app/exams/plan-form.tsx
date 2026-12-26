"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, findCategory } from "@/lib/categories";
import { clearAfterSubmit } from "@/lib/clear-form";
import {
  checkPlan,
  DEFAULT_MINUTES,
  examDates,
  MAX_PLAN_NAME_LENGTH,
  PLAN_MINUTES,
  WEEKDAYS,
  type ExamPlan,
} from "@/lib/exam-plan";
import { savePlanAction } from "./actions";

type Topic = { id: number; name: string; category: string };
type Props = {
  today: string;
  /** The plan to change. None for a new one. */
  plan?: ExamPlan;
  /** The topics in the plan. */
  chosen?: number[];
  /** Topics to choose from. */
  topics: Topic[];
};

const HINT = "text-sm text-muted-foreground";
const OPTION =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-full border text-sm font-medium has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

export function PlanForm(props: Props) {
  const [round, setRound] = useState(0);
  return <Form key={round} {...props} onSaved={() => setRound((count) => count + 1)} />;
}

function Form({ today, plan, chosen = [], topics, onSaved }: Props & { onSaved: () => void }) {
  const id = useId();
  const router = useRouter();
  const [category, setCategory] = useState(plan?.category ?? "");
  const [picked, setPicked] = useState(new Set(chosen));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const saved = useRef(false);
  const dates = examDates(today);
  const known = topics.filter((topic) => topic.category === category);

  // The page stays mounted but hidden once the plan opens. Start afresh then.
  const clear = useRef(onSaved);
  useEffect(
    () => () => {
      if (saved.current) clear.current();
    },
    [],
  );

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = {
      name: String(data.get("name")),
      category,
      examOn: String(data.get("examOn")),
      minutes: Number(data.get("minutes")),
      weekdays: data.getAll("weekday").map(Number),
      topicIds: known.filter((topic) => picked.has(topic.id)).map((topic) => topic.id),
      newTopics: String(data.get("newTopics")),
    };
    if (!plan) {
      clearAfterSubmit(event);
      setPicked(new Set());
    }
    const checked = checkPlan(input, today);
    if ("error" in checked) return setError(checked.error);
    setError(undefined);
    setSaving(true);
    try {
      const result = await savePlanAction(plan?.id ?? null, input);
      if ("error" in result) {
        setError(result.error);
        setSaving(false);
        return;
      }
      saved.current = true;
      router.push(`/exams/${result.planId}`);
    } catch {
      setError("Could not save the plan. Check your connection and try again.");
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      className="flex flex-col gap-6 rounded-3xl bg-card p-5 shadow-soft"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Exam name</Label>
        <Input
          id={`${id}-name`}
          name="name"
          defaultValue={plan?.name}
          placeholder="Biology, end of term"
          maxLength={MAX_PLAN_NAME_LENGTH}
          autoComplete="off"
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        {plan ? (
          <p className="text-sm">
            <span className="font-medium">Subject:</span> {findCategory(category)?.label}
          </p>
        ) : (
          <>
            <Label htmlFor={`${id}-subject`}>Subject</Label>
            <select
              id={`${id}-subject`}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              required
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="" disabled>
                Choose a subject
              </option>
              {CATEGORIES.map(({ id: value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-date`}>Exam date</Label>
        <Input
          id={`${id}-date`}
          name="examOn"
          type="date"
          min={dates.min}
          max={dates.max}
          defaultValue={plan?.examOn}
          required
        />
      </div>

      {known.length > 0 && (
        <fieldset>
          <legend className="text-sm font-medium">
            {plan ? "Topics" : "Topics you have studied"}
          </legend>
          <ul className="mt-1 divide-y">
            {known.map((topic) => (
              <li key={topic.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    checked={picked.has(topic.id)}
                    onChange={(event) => {
                      const next = new Set(picked);
                      if (event.target.checked) next.add(topic.id);
                      else next.delete(topic.id);
                      setPicked(next);
                    }}
                    className="size-5 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 wrap-anywhere">{topic.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-topics`}>{known.length > 0 ? "Add more topics" : "Topics"}</Label>
        <p id={`${id}-topics-hint`} className={HINT}>
          One on each line. You can paste them from your notes.
        </p>
        <Textarea
          id={`${id}-topics`}
          name="newTopics"
          aria-describedby={`${id}-topics-hint`}
          rows={4}
          placeholder={"Photosynthesis\nCell division"}
          className="min-h-28 text-base"
        />
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Free time each day, in minutes</legend>
        <div className="grid grid-cols-5 gap-2">
          {PLAN_MINUTES.map((option) => (
            <label key={option} className={OPTION}>
              <input
                type="radio"
                name="minutes"
                value={option}
                defaultChecked={option === (plan?.minutes ?? DEFAULT_MINUTES)}
                className="sr-only"
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Days you can study</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {WEEKDAYS.map(({ day, short, long }) => (
            <label key={day} className={OPTION}>
              <input
                type="checkbox"
                name="weekday"
                value={day}
                aria-label={long}
                defaultChecked={plan ? plan.weekdays.includes(day) : true}
                className="sr-only"
              />
              <span aria-hidden>{short}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <FormError>{error}</FormError>
      <Button type="submit" size="lg" disabled={saving}>
        {saving ? "Please wait…" : plan ? "Save changes" : "Make my plan"}
      </Button>
    </form>
  );
}
