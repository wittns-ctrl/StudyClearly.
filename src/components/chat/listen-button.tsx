"use client";

import { SquareIcon, Volume2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { detectLanguage } from "@/lib/language";
import { pickVoice, toPieces } from "@/lib/read-aloud";

/** "French", in English like the rest of the site. */
const nameOf = (language: string) =>
  new Intl.DisplayNames(["en"], { type: "language" }).of(language) ?? "this language";

/** Reads an answer aloud with a voice of the device. Nothing is sent anywhere. */
export function ListenButton({
  text,
  onProblem,
}: {
  text: string;
  onProblem: (problem: string | undefined) => void;
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  /** The pieces being said. Some browsers go silent if nothing holds on to them. */
  const playing = useRef<SpeechSynthesisUtterance[]>([]);

  // Some browsers load their voices only once they are asked for them.
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    return () => {
      if (playing.current.length > 0) window.speechSynthesis.cancel();
      playing.current = [];
      setIsPlaying(false);
    };
  }, []);

  function stop() {
    playing.current = [];
    setIsPlaying(false);
    window.speechSynthesis.cancel();
  }

  function play() {
    onProblem(undefined);
    const speech = window.speechSynthesis;
    if (!speech) return onProblem("This browser cannot read aloud. Try another one.");
    const pieces = toPieces(text);
    if (pieces.length === 0) return onProblem("There are no words to read aloud here.");
    const language = detectLanguage(pieces.join(" ")) ?? "en";
    const voice = pickVoice(speech.getVoices(), language, navigator.languages);
    if (!voice) {
      return onProblem(
        `This device has no ${nameOf(language)} voice. You may be able to add one in its settings, under text to speech.`,
      );
    }

    // Stops another answer, too.
    speech.cancel();
    const queue = pieces.map((piece) => {
      const part = new SpeechSynthesisUtterance(piece);
      part.voice = voice;
      part.lang = voice.lang;
      return part;
    });
    const end = (problem?: string) => {
      if (playing.current !== queue) return;
      playing.current = [];
      setIsPlaying(false);
      if (problem) onProblem(problem);
    };
    queue.at(-1)!.onend = () => end();
    for (const part of queue) {
      part.onerror = ({ error }) => {
        const isStopped = error === "canceled" || error === "interrupted";
        end(isStopped ? undefined : "Your device could not read this aloud. Please try again.");
      };
    }
    playing.current = queue;
    setIsPlaying(true);
    for (const part of queue) speech.speak(part);
  }

  return (
    <Button
      variant="ghost"
      size="lg"
      className="min-w-11 px-3 text-sm text-muted-foreground"
      onClick={isPlaying ? stop : play}
    >
      {isPlaying ? <SquareIcon aria-hidden /> : <Volume2Icon aria-hidden />}
      <span className="sr-only sm:not-sr-only">{isPlaying ? "Stop" : "Listen"}</span>
    </Button>
  );
}
