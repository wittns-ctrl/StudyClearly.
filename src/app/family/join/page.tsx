import type { Metadata } from "next";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { EnterCodeForm } from "../family-parts";

export const metadata: Metadata = { title: "Follow your child" };

export default function JoinFamilyPage() {
  return (
    <BandPage title="Follow your child" width="max-w-xl">
      <Suspense fallback={<LoadingCard />}>
        <Join />
      </Suspense>
    </BandPage>
  );
}

async function Join() {
  await requireUser();
  return (
    <section className="flex flex-col gap-5 rounded-3xl bg-card p-5 shadow-soft">
      <p className="text-muted-foreground">
        You will see the days your child studied, their topics with a level, and their badges. You
        will not see their questions, answers or scores. Your child says yes first.
      </p>
      <EnterCodeForm />
    </section>
  );
}
