import { ChevronLeftIcon, FileTextIcon, LayersIcon, ListChecksIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocalDate } from "@/components/local-date";
import { LoadingCard, PageBand } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { isUuid } from "@/lib/chats";
import { ITEM_KINDS } from "@/lib/group";
import {
  CHILD_HELPLINE,
  loadGroup,
  requireGroupUser,
  type Group,
  type GroupItem,
} from "@/lib/groups";
import { SITE_URL } from "@/lib/site-url";
import { Invite, LeaveGroup, People, Requests } from "./group-people";

export const metadata: Metadata = { title: "Group" };

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";
const ICONS = { quiz: ListChecksIcon, cards: LayersIcon, note: FileTextIcon };

export default function GroupPage({ params }: PageProps<"/groups/[groupId]">) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense
        fallback={
          <PageBand compact>
            <LoadingCard />
          </PageBand>
        }
      >
        <OneGroup params={params} />
      </Suspense>
    </main>
  );
}

async function OneGroup({ params }: Pick<PageProps<"/groups/[groupId]">, "params">) {
  const user = await requireGroupUser();
  const { groupId } = await params;
  const group = isUuid(groupId) ? await loadGroup(user.id, groupId) : null;
  if (!group) notFound();
  return (
    <>
      <PageBand compact>
        <div className="flex flex-col gap-2.5">
          <Link
            href="/groups"
            className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeftIcon aria-hidden className="size-4" />
            Groups
          </Link>
          <h1 className="text-2xl font-semibold wrap-anywhere sm:text-3xl">{group.name}</h1>
          <p className="text-sm text-muted-foreground">
            You are <span className="font-medium wrap-anywhere">{group.myName}</span> here.
          </p>
        </div>
      </PageBand>
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 pt-4">
        {group.status === "waiting" ? <Waiting group={group} /> : <Inside group={group} />}
      </div>
    </>
  );
}

function Waiting({ group }: { group: Group }) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">Waiting for the owner</h2>
      <p className="text-muted-foreground">
        The person who started this group has to let you in. Look here again later.
      </p>
      <LeaveGroup groupId={group.id} label="Take back my request" isWaiting />
    </section>
  );
}

function Inside({ group }: { group: Extract<Group, { status: "member" }> }) {
  const waiting = group.people.filter((person) => person.isWaiting);
  const members = group.people.filter((person) => !person.isWaiting);
  return (
    <>
      {waiting.length > 0 && <Requests people={waiting} />}
      {group.isOwner && (members.length === 1 || !group.code) && (
        <Invite groupId={group.id} code={group.code} until={group.codeUntil} siteUrl={SITE_URL} />
      )}
      <section className={CARD}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Shared here</h2>
          <Link href={`/groups/${group.id}/share`} className={buttonVariants({ size: "lg" })}>
            Share
          </Link>
        </div>
        {group.items.length === 0 ? (
          <p className="text-muted-foreground">
            Nothing yet. Share one of your quizzes, flashcards or notes.
          </p>
        ) : (
          <ul className="divide-y">
            {group.items.map((item) => (
              <Item key={item.id} groupId={group.id} item={item} />
            ))}
          </ul>
        )}
      </section>
      <People people={members} isOwner={group.isOwner} helpline={CHILD_HELPLINE} />
      {group.isOwner && members.length > 1 && group.code && (
        <Invite groupId={group.id} code={group.code} until={group.codeUntil} siteUrl={SITE_URL} />
      )}
      <LeaveGroup groupId={group.id} label="Leave the group" isOwner={group.isOwner} />
    </>
  );
}

function Item({ groupId, item }: { groupId: string; item: GroupItem }) {
  const Icon = ICONS[item.kind];
  const { length } = item.cheers;
  return (
    <li>
      <Link
        href={`/groups/${groupId}/item/${item.id}`}
        className="flex gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
      >
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text">
          <Icon aria-hidden className="size-4.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium wrap-anywhere">{item.title}</span>
          <span className="text-sm text-muted-foreground wrap-anywhere">
            {ITEM_KINDS[item.kind]} from {item.isMine ? "you" : item.by} ·{" "}
            <LocalDate iso={item.createdAt} />
            {length > 0 && ` · ${length} ${length === 1 ? "cheer" : "cheers"}`}
          </span>
        </span>
      </Link>
    </li>
  );
}
