"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { sendTo } from "@/lib/auto-save";
import type { EssayText } from "@/lib/essay";
import { newId } from "@/lib/quiz-client";
import { TaskForm, type Task } from "../task-form";

const save = sendTo<EssayText>("/api/essays");

export function NewEssay() {
  const [round, setRound] = useState(0);
  return <Start key={round} onStarted={() => setRound((count) => count + 1)} />;
}

function Start({ onStarted }: { onStarted: () => void }) {
  const router = useRouter();
  const [id] = useState(newId);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string>();

  // The page stays mounted but hidden once the essay opens. Start afresh then.
  const isStarted = useRef(false);
  const clear = useRef(onStarted);
  useEffect(
    () => () => {
      if (isStarted.current) clear.current();
    },
    [],
  );
  /** Each try, because a reply can get lost although the essay was saved. */
  const known = useRef<string[]>([]);

  async function start(task: Task) {
    setError(undefined);
    setIsStarting(true);
    const version = newId();
    const reply = await save(
      {
        ...task,
        draft: "",
        answers: [],
        id,
        version,
        isNew: true,
        known: known.current,
        copyOf: null,
      },
      false,
    );
    if ("ok" in reply) {
      isStarted.current = true;
      router.replace(`/essays/${id}`);
      return;
    }
    known.current.push(version);
    setError(reply.error);
    setIsStarting(false);
  }

  return (
    <section className="rounded-3xl bg-card p-5 shadow-soft">
      <TaskForm
        label="Start"
        busyLabel="Starting…"
        isBusy={isStarting}
        error={error}
        onSubmit={(task) => void start(task)}
      />
    </section>
  );
}
