import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import type { Saving } from "@/lib/auto-save";

/**
 * The bottom of a card where something is written: whether it is saved, and the main button. It
 * stays in view, so that a problem is never hidden below a long text. The card has p-4 sm:p-5.
 */
export function SaveBar({
  saving,
  what,
  onKeep,
  onDrop,
  isBusy,
  children,
}: {
  saving: Saving;
  what: "note" | "essay";
  /** Keeps the words on the screen as a new one, or tries again if there was no room. */
  onKeep: () => void;
  /** Gives them up, for the text that another screen saved. */
  onDrop: () => void;
  isBusy: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 -mb-4 rounded-b-3xl border-t bg-card px-4 py-3 sm:-mx-5 sm:-mb-5 sm:px-5">
      {saving.state === "stopped" ? (
        <div className="flex flex-col gap-3">
          <FormError>{saving.error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" className="text-sm" disabled={isBusy} onClick={onKeep}>
              {saving.code === "limit" ? "Try again" : `Keep as a new ${what}`}
            </Button>
            {saving.code === "changed" && (
              <Button
                variant="outline"
                size="lg"
                className="text-sm"
                disabled={isBusy}
                onClick={onDrop}
              >
                Drop my words
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {saving.state === "saving" && "Saving…"}
            {saving.state === "saved" && "Saved"}
            {saving.state === "failed" && "Not saved yet. Sage keeps trying."}
            {saving.state === "idle" && "Sage saves as you write."}
          </p>
          {children}
        </div>
      )}
    </div>
  );
}
