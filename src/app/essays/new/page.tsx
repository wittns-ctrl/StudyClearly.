import type { Metadata } from "next";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { NewEssay } from "./new-essay";

export const metadata: Metadata = { title: "New essay" };

export default function NewEssayPage() {
  return (
    <BandPage title="New essay">
      <Suspense fallback={<LoadingCard />}>
        <Start />
      </Suspense>
    </BandPage>
  );
}

async function Start() {
  await requireUser();
  return <NewEssay />;
}
