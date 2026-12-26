import { ChevronRightIcon, HeartHandshakeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { loadFamily, type Family } from "@/lib/families";
import { MAX_PARENTS } from "@/lib/family";
import { SITE_URL } from "@/lib/site-url";
import { FamilyCode, MakeCode, Parent, ParentRequest } from "./family-parts";

export const metadata: Metadata = { title: "Family" };

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";

export default function FamilyPage() {
  return (
    <BandPage title="Family" width="max-w-xl">
      <Suspense fallback={<LoadingCard />}>
        <FamilyCards />
      </Suspense>
    </BandPage>
  );
}

async function FamilyCards() {
  const user = await requireUser();
  const { code, parents, children } = await loadFamily(user.id);
  const isParentOnly = children.length > 0 && parents.length === 0 && !code;
  return (
    <>
      {parents
        .filter(({ isAccepted }) => !isAccepted)
        .map(({ id, relation }) => (
          <ParentRequest key={id} id={id} relation={relation} />
        ))}
      {children.length > 0 && <Children items={children} />}
      {isParentOnly ? (
        <details className="rounded-3xl bg-card px-5 shadow-soft">
          <summary className="flex min-h-14 cursor-pointer items-center rounded-xl font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
            Do you study here, too?
          </summary>
          <div className="flex flex-col gap-3 pb-5">
            <Parents code={code} parents={parents} />
          </div>
        </details>
      ) : (
        <section className={CARD}>
          <Parents code={code} parents={parents} />
        </section>
      )}
      {children.length === 0 && (
        <p className="px-5 text-sm text-muted-foreground">
          Are you a parent?{" "}
          <Link href="/family/join" className="inline-block py-1 underline underline-offset-4">
            Type the code from your child
          </Link>
        </p>
      )}
    </>
  );
}

function Parents({ code, parents }: Pick<Family, "code" | "parents">) {
  const accepted = parents.filter(({ isAccepted }) => isAccepted);
  return (
    <>
      {accepted.length === 0 ? (
        <>
          <HeartHandshakeIcon aria-hidden className="size-6 text-brand" />
          <h2 className="font-medium">Show a parent how you are doing</h2>
        </>
      ) : (
        <>
          <h2 className="font-medium">Who can see your progress</h2>
          <ul className="flex flex-col">
            {accepted.map(({ id, relation }) => (
              <Parent key={id} id={id} relation={relation} />
            ))}
          </ul>
        </>
      )}
      <WhatTheySee />
      {code ? (
        <FamilyCode code={code.code} until={code.until} siteUrl={SITE_URL} />
      ) : (
        parents.length < MAX_PARENTS && <MakeCode isFirst={parents.length === 0} />
      )}
    </>
  );
}

function WhatTheySee() {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
      <li>They see the days you studied, the names and levels of your topics, and your badges.</li>
      <li>They never see your questions, answers, scores, notes or essays.</li>
      <li>You say yes first, and you can end it at any time.</li>
    </ul>
  );
}

function Children({ items }: { items: Family["children"] }) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">Your children</h2>
      <ul className="divide-y">
        {items.map(({ id, name, isAccepted }) => (
          <li key={id}>
            <Link
              href={`/family/${id}`}
              className="flex min-h-14 items-center gap-3 rounded-xl py-2 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium wrap-anywhere">{name}</span>
                <span className="text-sm text-muted-foreground">
                  {isAccepted ? "See the progress" : "Waiting for a yes"}
                </span>
              </span>
              <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/family/join"
        className={`${buttonVariants({ variant: "outline", size: "lg" })} self-start`}
      >
        Add another child
      </Link>
    </section>
  );
}
