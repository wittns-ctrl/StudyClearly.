import { PenLineIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LocalDate } from "@/components/local-date";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { listEssays } from "@/lib/essays";

export const metadata: Metadata = { title: "Essays" };

export default function EssaysPage() {
  return (
    <BandPage
      title="Essays"
      aside={
        <Link href="/essays/new" className={buttonVariants({ size: "lg" })}>
          New essay
        </Link>
      }
    >
      <Suspense fallback={<LoadingCard />}>
        <Essays />
      </Suspense>
    </BandPage>
  );
}

async function Essays() {
  await requireUser();
  const essays = await listEssays();
  if (essays.length === 0) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <PenLineIcon aria-hidden className="size-6 text-brand" />
        <h2 className="font-medium">Your writing coach</h2>
        <p className="text-muted-foreground">
          You write every word. Sage helps you to find and order your ideas, and shows you what to
          improve in your draft.
        </p>
        <Link href="/essays/new" className={buttonVariants({ size: "lg" })}>
          Start my first essay
        </Link>
      </section>
    );
  }
  return (
    <section aria-label="Your essays" className="rounded-3xl bg-card px-5 py-2 shadow-soft">
      <ul className="divide-y">
        {essays.map(({ id, question, kind, updatedAt }) => (
          <li key={id}>
            <Link
              href={`/essays/${id}`}
              className="flex flex-col gap-0.5 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <span className="line-clamp-2 font-medium wrap-anywhere">{question}</span>
              <span className="text-sm text-muted-foreground">
                {kind} · <LocalDate iso={updatedAt} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
