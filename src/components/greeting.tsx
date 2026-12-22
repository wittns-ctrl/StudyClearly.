"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** "Good evening!", by the learner's own clock. The server cannot know it, so says "Hello!". */
export function Greeting() {
  const greeting = useSyncExternalStore(subscribe, greet, () => "Hello!");
  return <>{greeting}</>;
}

function greet() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Good morning!";
  if (hour >= 12 && hour < 18) return "Good afternoon!";
  return "Good evening!";
}
