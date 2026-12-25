import { UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { listGroups, requireGroupUser } from "@/lib/groups";

export const metadata: Metadata = { title: "Groups" };

export default function GroupsPage() {
  return (
    <BandPage title="Groups">
      <Suspense fallback={<LoadingCard />}>
        <Groups />
      </Suspense>
    </BandPage>
  );
}

const count = (number: number, one: string, more: string) =>
  `${number} ${number === 1 ? one : more}`;

async function Groups() {
  const user = await requireGroupUser();
  const groups = await listGroups(user.id);
  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
        {groups.length === 0 && (
          <>
            <UsersIcon aria-hidden className="size-6 text-brand" />
            <h2 className="font-medium">Study with people you know</h2>
            <p className="text-muted-foreground">
              Share quizzes, flashcards and notes in a small private group. There is no chat, and
              only people with your code can ask to join.
            </p>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Link href="/groups/join" className={buttonVariants({ size: "lg" })}>
            Join with a code
          </Link>
          <Link href="/groups/new" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Start a group
          </Link>
        </div>
      </section>
      {groups.length > 0 && (
        <section aria-label="Your groups" className="rounded-3xl bg-card px-5 py-2 shadow-soft">
          <ul className="divide-y">
            {groups.map((group) => (
              <li key={group.id}>
                <Link
                  href={`/groups/${group.id}`}
                  className="flex items-center gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-medium wrap-anywhere">{group.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {group.status === "waiting"
                        ? "Waiting for the owner to let you in"
                        : `${count(group.members, "person", "people")} · ${count(group.items, "thing", "things")} shared`}
                    </span>
                  </span>
                  {group.waiting > 0 && (
                    <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-text">
                      {group.waiting} waiting
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
