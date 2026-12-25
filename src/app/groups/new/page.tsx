import type { Metadata } from "next";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireGroupUser } from "@/lib/groups";
import { NewGroupForm } from "../group-forms";

export const metadata: Metadata = { title: "Start a group" };

export default function NewGroupPage() {
  return (
    <BandPage title="Start a group" width="max-w-xl">
      <Suspense fallback={<LoadingCard />}>
        <Start />
      </Suspense>
    </BandPage>
  );
}

async function Start() {
  await requireGroupUser();
  return (
    <section className="rounded-3xl bg-card p-5 shadow-soft">
      <NewGroupForm />
    </section>
  );
}
