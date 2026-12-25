"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { Failure } from "@/components/chat/study-failure";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { requestMock } from "@/lib/mock-client";
import { MOCK_SIZES, type MockSize } from "@/lib/mock-exam";
import type { MockSource } from "@/lib/mock-exams";
import { newId, type StudyFailure } from "@/lib/quiz-client";

const BUSY_WAIT_MS = 3_000;
const MAX_BUSY_WAITS = 40;

type Props = {
  plans: MockSource[];
  subjects: MockSource[];
  /** The plan that the learner came from, if any. */
  chosen: string;
};

export function MockForm(props: Props) {
  const [round, setRound] = useState(0);
  return <Form key={round} {...props} onMade={() => setRound((count) => count + 1)} />;
}

function Form({ plans, subjects, chosen, onMade }: Props & { onMade: () => void }) {
  const id = useId();
  const router = useRouter();
  const sources = [...plans, ...subjects];
  const [sourceId, setSourceId] = useState(
    () => (sources.find((source) => source.id === chosen) ?? sources[0]).id,
  );
  const [size, setSize] = useState<MockSize>(MOCK_SIZES[0]);
  /** Null until the learner changes them: then it is the topics that need practice most. */
  const [picked, setPicked] = useState<number[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<StudyFailure | null>(null);
  // Kept for "Try again", so that a lost connection does not count the exam twice.
  const [attempt, setAttempt] = useState<{ id: string; of: string } | null>(null);
  const source = sources.find((other) => other.id === sourceId) ?? sources[0];
  const topicIds = picked ?? source.topics.slice(0, size.maxTopics).map((topic) => topic.id);

  // The page stays mounted but hidden once the exam opens. Start afresh then.
  const made = useRef(false);
  const clear = useRef(onMade);
  useEffect(
    () => () => {
      if (made.current) clear.current();
    },
    [],
  );

  async function write(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writing) return;
    setFailure(null);
    if (topicIds.length === 0 || topicIds.length > size.maxTopics) {
      const most = `Choose up to ${size.maxTopics} topics for ${size.length} questions.`;
      return setError(topicIds.length === 0 ? "Choose at least one topic." : most);
    }
    setError(undefined);
    setWriting(true);
    const of = JSON.stringify([source.category, size.length, topicIds]);
    const mockId = attempt?.of === of ? attempt.id : newId();
    setAttempt({ id: mockId, of });
    for (let waits = 0; ; waits += 1) {
      const reply = await requestMock({
        action: "create",
        mockId,
        category: source.category,
        length: size.length,
        // Those that need it most come first, and get the extra questions.
        topicIds: source.topics
          .map((topic) => topic.id)
          .filter((other) => topicIds.includes(other)),
      });
      if (!("error" in reply)) {
        made.current = true;
        router.push(`/exams/mock/${mockId}`);
        return;
      }
      if (reply.code !== "busy" || waits === MAX_BUSY_WAITS) {
        setFailure(reply);
        setWriting(false);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
    }
  }

  const options = (list: MockSource[]) =>
    list.map(({ id: value, label }) => (
      <option key={value} value={value}>
        {label}
      </option>
    ));

  return (
    <form
      onSubmit={write}
      noValidate
      className="flex flex-col gap-6 rounded-3xl bg-card p-5 shadow-soft"
    >
      <p className="text-muted-foreground">
        Practise like the real thing: no help until the end, then your score and the answers.
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-source`}>What is it about?</Label>
        <select
          id={`${id}-source`}
          value={source.id}
          disabled={writing}
          onChange={(event) => {
            setSourceId(event.target.value);
            setPicked(null);
          }}
          className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {plans.length > 0 && <optgroup label="Your exam plans">{options(plans)}</optgroup>}
          {subjects.length > 0 && <optgroup label="Your subjects">{options(subjects)}</optgroup>}
        </select>
      </div>

      <fieldset disabled={writing}>
        <legend className="mb-2 text-sm font-medium">How long?</legend>
        <div className="grid grid-cols-2 gap-2">
          {MOCK_SIZES.map((option) => (
            <label
              key={option.length}
              className="flex min-h-11 cursor-pointer flex-col rounded-2xl border p-3 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name={`${id}-length`}
                checked={option.length === size.length}
                onChange={() => setSize(option)}
                className="sr-only"
              />
              <span className="font-medium">{option.length} questions</span>
              <span className="text-sm">about {option.minutes} minutes</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset disabled={writing}>
        <legend className="text-sm font-medium">Topics</legend>
        <p className="text-sm text-muted-foreground">
          Choose up to {size.maxTopics}. Those that need practice most are first.
        </p>
        <ul className="mt-1 divide-y">
          {source.topics.map((topic) => (
            <li key={topic.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox"
                  checked={topicIds.includes(topic.id)}
                  onChange={(event) =>
                    setPicked(
                      event.target.checked
                        ? [...topicIds, topic.id]
                        : topicIds.filter((other) => other !== topic.id),
                    )
                  }
                  className="size-5 shrink-0 accent-primary"
                />
                <span className="min-w-0 wrap-anywhere">{topic.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <FormError>{error}</FormError>
      {failure && <Failure failure={failure} />}
      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" disabled={writing}>
          {writing ? "Writing your exam…" : "Write my exam"}
        </Button>
        <p role="status" className="text-center text-sm text-muted-foreground">
          {writing
            ? "This can take half a minute. The clock has not started."
            : `Uses ${size.cost} of today's questions. Marking is free.`}
        </p>
      </div>
    </form>
  );
}
