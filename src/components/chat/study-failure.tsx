"use client";

import Link from "next/link";
import { createContext, use } from "react";
import { FormError } from "@/components/form-message";
import { buttonVariants } from "@/components/ui/button";
import type { StudyFailure } from "@/lib/quiz-client";

/** Closes the dialog when a link leads away, because the page behind it stays mounted. */
export const CloseContext = createContext<() => void>(() => {});

/** Why a quiz or flashcards could not be made, and where to get more questions. */
export function Failure({ failure }: { failure: StudyFailure }) {
  const close = use(CloseContext);
  return (
    <div className="flex flex-col gap-3">
      <FormError>{failure.error}</FormError>
      {failure.offer && (
        <Link
          href={failure.offer === "signup" ? "/signup" : "/plans"}
          onClick={close}
          className={buttonVariants({ size: "lg" })}
        >
          {failure.offer === "signup" ? "Create a free account" : "See plans"}
        </Link>
      )}
    </div>
  );
}
