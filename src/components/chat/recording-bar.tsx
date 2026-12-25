import { LoaderCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_RECORDING_SECONDS } from "@/lib/recording";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Takes the place of the buttons under the question box while Sage listens. */
export function RecordingBar({
  state,
  seconds,
  onStop,
  onCancel,
}: {
  state: "asking" | "recording" | "writing";
  seconds: number;
  onStop: () => void;
  onCancel: () => void;
}) {
  return (
    <div role="group" aria-label="Recording" className="flex items-center gap-2">
      <p className="flex min-w-0 flex-1 items-center gap-2 pl-1 text-sm">
        {state === "recording" ? (
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse"
          />
        ) : (
          <LoaderCircleIcon aria-hidden className="size-4 shrink-0 animate-spin" />
        )}
        {/* The time left is not in here, or it would be read out every second. */}
        <span role="status">
          {state === "asking"
            ? "Allow the microphone…"
            : state === "recording"
              ? "Listening"
              : "Writing it down…"}
        </span>
        {state === "recording" && (
          <span aria-hidden className="text-muted-foreground tabular-nums">
            {clock(Math.max(MAX_RECORDING_SECONDS - seconds, 0))}
          </span>
        )}
      </p>
      <Button type="button" variant="ghost" size="lg" className="px-3 text-sm" onClick={onCancel}>
        Cancel
      </Button>
      {state === "recording" && (
        <Button type="button" size="lg" autoFocus onClick={onStop}>
          Done
        </Button>
      )}
    </div>
  );
}
