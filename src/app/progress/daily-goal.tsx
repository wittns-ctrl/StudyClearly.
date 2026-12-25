"use client";

import { CheckIcon } from "lucide-react";
import { useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { DAILY_GOALS, lastWeek, streakLength, type StudyDay } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { setDailyGoalAction } from "./actions";

/** Points today, the last 7 days and the streak. Never mentions what was missed. */
export function DailyGoal({
  goal: savedGoal,
  history,
  today,
}: {
  goal: number;
  history: StudyDay[];
  today: string;
}) {
  const id = useId();
  const [goal, setGoal] = useState(savedGoal);
  const [error, setError] = useState<string>();
  const week = lastWeek(history, today);
  const points = week[6].points;
  const streak = streakLength(history, today);
  const studied = week.filter((day) => day.points > 0).length;
  const isReached = points >= goal;

  function choose(next: number) {
    const before = goal;
    setGoal(next);
    setError(undefined);
    const undo = (failure: string) => {
      setGoal(before);
      setError(failure);
    };
    void setDailyGoalAction(next)
      .then((result) => result.error && undo(result.error))
      .catch(() => undo("Could not save your goal. Check your connection and try again."));
  }

  return (
    <section className="flex flex-col gap-5 rounded-3xl bg-card p-5 shadow-soft">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-medium">Today&apos;s goal</h2>
          <p>
            <span className="text-lg font-semibold">{points}</span>
            <span className="text-muted-foreground"> of {goal} points</span>
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Points today"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={Math.min(points, goal)}
          aria-valuetext={`${points} of ${goal} points`}
          className="h-3 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-brand transition-[width] motion-reduce:transition-none"
            style={{ width: `${Math.min(100, (points / goal) * 100)}%` }}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {isReached
            ? "Goal reached. Well done! Anything more today is a bonus."
            : "Each question you ask, card you review and quiz question you answer gives 1 point."}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <ul className="grid grid-cols-7 gap-1.5 text-center text-xs">
          {week.map(({ day, points: earned }) => {
            const date = new Date(`${day}T12:00:00Z`);
            const name = (weekday: "short" | "long") =>
              date.toLocaleDateString("en", { weekday, timeZone: "UTC" });
            return (
              <li key={day} className="flex flex-col items-center gap-1">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-8 place-items-center rounded-full",
                    earned > 0 ? "bg-primary text-primary-foreground" : "bg-muted",
                    day === today && "ring-2 ring-brand ring-offset-2 ring-offset-card",
                  )}
                >
                  {earned > 0 && <CheckIcon className="size-4" />}
                </span>
                <span aria-hidden>{name("short")}</span>
                <span className="sr-only">
                  {day === today ? "Today" : name("long")}: {earned}{" "}
                  {earned === 1 ? "point" : "points"}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-sm">
          {streak >= 2 ? (
            <>
              <strong>{streak}-day streak.</strong> A day off does not break it.
            </>
          ) : studied > 0 ? (
            `You studied on ${studied} of the last 7 days. Every bit counts.`
          ) : (
            "A few minutes is enough to begin."
          )}
        </p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm text-muted-foreground">Points a day</legend>
        <div className="grid grid-cols-4 gap-2">
          {DAILY_GOALS.map((option) => (
            <label
              key={option}
              className="flex h-11 cursor-pointer items-center justify-center rounded-full border text-sm font-medium has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name={`${id}-goal`}
                value={option}
                checked={goal === option}
                onChange={() => choose(option)}
                className="sr-only"
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
      <FormError>{error}</FormError>
    </section>
  );
}
