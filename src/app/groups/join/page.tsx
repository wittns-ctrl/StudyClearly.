import type { Metadata } from "next";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { readCode, showCode } from "@/lib/group";
import { requireGroupUser } from "@/lib/groups";
import { JoinForm } from "../group-forms";

export const metadata: Metadata = { title: "Join a group", referrer: "no-referrer" };

export default function JoinGroupPage({ searchParams }: PageProps<"/groups/join">) {
  return (
    <BandPage title="Join a group" width="max-w-xl">
      <Suspense fallback={<LoadingCard />}>
        <Join searchParams={searchParams} />
      </Suspense>
    </BandPage>
  );
}

async function Join({ searchParams }: Pick<PageProps<"/groups/join">, "searchParams">) {
  await requireGroupUser();
  const code = readCode((await searchParams).code);
  return (
    <section className="rounded-3xl bg-card p-5 shadow-soft">
      <JoinForm key={code} code={code ? showCode(code) : ""} />
    </section>
  );
}
