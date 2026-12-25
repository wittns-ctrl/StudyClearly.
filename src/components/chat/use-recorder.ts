"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_RECORDING_BYTES,
  MAX_RECORDING_SECONDS,
  RECORDING_BITS_PER_SECOND,
  requestText,
} from "@/lib/recording";

/** Quieter than this, there was no speech, or the microphone is off. */
const SILENCE = 0.01;
const MIN_SECONDS = 0.6;
const NOT_HEARD =
  "Sage did not hear any words. Check that your microphone is on, and speak a little closer.";

type Session = {
  /** Aborted to drop the recording. */
  cancel: AbortController;
  stop?: () => void;
};

/** Records the learner and turns it into text. The recording is only ever held in memory. */
export function useRecorder({
  onText,
  onProblem,
}: {
  onText: (text: string) => void;
  onProblem: (problem: string | undefined) => void;
}) {
  const [state, setState] = useState<"off" | "asking" | "recording" | "writing">("off");
  const [seconds, setSeconds] = useState(0);
  const session = useRef<Session | null>(null);

  function cancel() {
    session.current?.cancel.abort();
    session.current = null;
    setState("off");
  }
  // Also when the page is hidden behind another one: never record out of sight.
  useEffect(() => cancel, []);

  function fail(problem: string) {
    cancel();
    onProblem(problem);
  }

  async function start() {
    if (session.current) return;
    onProblem(undefined);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return onProblem("This browser cannot record. You can still type your question.");
    }
    const current: Session = { cancel: new AbortController() };
    const { signal } = current.cancel;
    session.current = current;
    setSeconds(0);
    setState("asking");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (!signal.aborted) fail(microphoneProblem(error));
      return;
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (signal.aborted) return release();

    try {
      const loudest = listenForSound(stream);
      const recorder = new MediaRecorder(stream, {
        audioBitsPerSecond: RECORDING_BITS_PER_SECOND,
      });
      const parts: Blob[] = [];
      const began = performance.now();
      const length = () => (performance.now() - began) / 1000;
      const clock = setInterval(() => {
        setSeconds(Math.floor(length()));
        if (length() >= MAX_RECORDING_SECONDS) current.stop?.();
      }, 250);
      const end = () => {
        clearInterval(clock);
        release();
      };
      signal.addEventListener("abort", () => {
        end();
        if (recorder.state !== "inactive") recorder.stop();
      });
      recorder.ondataavailable = ({ data }) => parts.push(data);
      recorder.onstop = async () => {
        end();
        const peak = loudest();
        if (signal.aborted) return;
        if (length() < MIN_SECONDS) return fail("That was very short. Tap Done after you speak.");
        if (peak !== null && peak < SILENCE) return fail(NOT_HEARD);
        const recording = new Blob(parts, { type: recorder.mimeType });
        if (recording.size > MAX_RECORDING_BYTES) {
          return fail("That recording is too long. Try a shorter one.");
        }
        setState("writing");
        const reply = await requestText(recording, signal);
        if (signal.aborted) return;
        if ("error" in reply) return fail(reply.error);
        cancel();
        onText(reply.text);
      };
      current.stop = () => {
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.start();
      setState("recording");
    } catch {
      release();
      fail("This browser cannot record. You can still type your question.");
    }
  }

  return { state, seconds, start, cancel, stop: () => session.current?.stop?.() };
}

function microphoneProblem(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return "Sage may not use your microphone. Allow it in your browser's settings for this site, or type your question.";
  }
  if (name === "NotFoundError") return "No microphone was found. You can still type your question.";
  return "Your microphone could not be used. Another app may be using it.";
}

/** Returns a function that stops listening and gives the loudest sound, or null if unknown. */
function listenForSound(stream: MediaStream): () => number | null {
  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  audio.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let loudest = 0;
  let measured = false;
  const timer = setInterval(() => {
    // Some phones keep it asleep, and then it would seem silent.
    if (audio.state !== "running") return;
    measured = true;
    analyser.getFloatTimeDomainData(samples);
    for (const sample of samples) loudest = Math.max(loudest, Math.abs(sample));
  }, 100);
  return () => {
    clearInterval(timer);
    void audio.close();
    return measured ? loudest : null;
  };
}
