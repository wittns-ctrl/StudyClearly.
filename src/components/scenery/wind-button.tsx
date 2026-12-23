"use client";

import { PauseIcon, WindIcon } from "lucide-react";
import { setWind, useWind } from "./wind-store";

/** Stops and starts all moving scenery. */
export function WindButton() {
  const blowing = useWind();
  return (
    <button
      type="button"
      onClick={() => setWind(!blowing)}
      className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-card/85 px-4 text-sm font-medium outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-ring/60"
    >
      {blowing ? (
        <PauseIcon aria-hidden className="size-4" />
      ) : (
        <WindIcon aria-hidden className="size-4" />
      )}
      {blowing ? "Pause wind" : "Play wind"}
    </button>
  );
}
