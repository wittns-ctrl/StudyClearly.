"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";
import { FormError } from "@/components/form-message";
import { requestMock } from "@/lib/mock-client";

/** The learner disagrees with the AI's mark. It is shown beside the score, and changes no level. */
export function OwnMark({ mockId, index, on }: { mockId: string; index: number; on: boolean }) {
  const id = useId();
  const router = useRouter();
  const [checked, setChecked] = useOptimistic(on);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function change(isOn: boolean) {
    setError(undefined);
    startTransition(async () => {
      setChecked(isOn);
      const reply = await requestMock({ action: "own", mockId, index, on: isOn });
      if ("error" in reply) setError(reply.error);
      else startTransition(() => router.refresh());
    });
  }

  return (
    <div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => change(event.target.checked)}
          aria-describedby={`${id}-hint`}
          className="size-5 shrink-0 accent-primary"
        />
        I think my answer is right
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        Shown beside your score. Your level stays the same.
      </p>
      <FormError>{error}</FormError>
    </div>
  );
}
