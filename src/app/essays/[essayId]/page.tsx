import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingCard, PageBand } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { getEssay } from "@/lib/essays";
import { EssayView } from "./essay-view";

export const metadata: Metadata = { title: "Essay" };

export default function EssayPage({ params }: PageProps<"/essays/[essayId]">) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense
        fallback={
          <PageBand compact>
            <LoadingCard />
          </PageBand>
        }
      >
        <OneEssay params={params} />
      </Suspense>
    </main>
  );
}

async function OneEssay({ params }: Pick<PageProps<"/essays/[essayId]">, "params">) {
  await requireUser();
  const essay = await getEssay((await params).essayId);
  if (!essay) notFound();
  return <EssayView key={essay.id} essay={essay} />;
}
