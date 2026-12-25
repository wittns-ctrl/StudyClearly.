"use client";

import { useEffect, useRef, useState } from "react";
import { requestMock } from "@/lib/mock-client";
import type { QuizAnswer } from "@/lib/quiz";

/** After the last key or tap, so that typing does not send every letter. */
const SAVE_AFTER_MS = 1_200;
const TRY_AGAIN_MS = 6_000;

/** The learner's answers, saved a moment after each change and when the page is left. */
export function useSavedAnswers(mockId: string, saved: QuizAnswer[]) {
  const [answers, setAnswers] = useState(saved);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  // What the saving works with, between renders.
  const work = useRef({ latest: saved, unsaved: false, sending: false, stopped: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Sends one at a time, so that an older save never arrives after a newer one. */
  async function send(keepalive = false) {
    const state = work.current;
    clearTimeout(timer.current);
    if (state.stopped || !state.unsaved || (state.sending && !keepalive)) return;
    state.unsaved = false;
    state.sending = true;
    setSaving("saving");
    const reply = await requestMock({ action: "save", mockId, answers: state.latest }, keepalive);
    state.sending = false;
    if ("error" in reply) {
      state.unsaved = true;
      setSaving("failed");
      if (!state.stopped) timer.current = setTimeout(() => void send(), TRY_AGAIN_MS);
    } else if (state.unsaved) {
      void send();
    } else {
      setSaving("saved");
    }
  }

  const sendNow = useRef(send);
  useEffect(() => {
    sendNow.current = send;
  });
  useEffect(() => {
    const state = work.current;
    const leave = () => void sendNow.current(true);
    const onHide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    // Asks before closing only while something is not saved.
    const warn = (event: BeforeUnloadEvent) => {
      if ((state.unsaved || state.sending) && !state.stopped) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", warn);
      leave();
    };
  }, []);

  return {
    answers,
    saving,
    setAnswer(index: number, answer: QuizAnswer) {
      const next = work.current.latest.map((other, place) => (place === index ? answer : other));
      work.current.latest = next;
      work.current.unsaved = true;
      // Handing in may have failed.
      work.current.stopped = false;
      setAnswers(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void send(), SAVE_AFTER_MS);
    },
    saveAgain: () => void send(),
    /** For handing in, which sends the answers itself. */
    stopSaving() {
      clearTimeout(timer.current);
      work.current.stopped = true;
    },
  };
}
