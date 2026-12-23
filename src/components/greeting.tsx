"use client";

import { useSyncExternalStore } from "react";
import { Em } from "@/components/accents";

const subscribe = () => () => {};

/** "Good evening", by the learner's own clock. The server cannot know it, so says "Hello!". */
export function Greeting() {
  const greeting = useSyncExternalStore(subscribe, greet, () => null);
  if (!greeting) return "Hello!";
  return (
    <>
      Good <Em>{greeting}</Em>
    </>
  );
}

function greet() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}
