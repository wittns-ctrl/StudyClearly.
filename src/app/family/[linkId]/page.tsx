import { CheckIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DetailPage, LoadingDetail } from "@/components/detail-page";
import { BadgeList, LevelBadge, TopicsBySubject } from "@/components/progress-parts";
import { requireUser } from "@/lib/account";
import { isUuid } from "@/lib/chats";
import { loadChild, loadFamily } from "@/lib/families";
import { lastFourWeeks, SHOWN_DAYS } from "@/lib/family";
import { cn } from "@/lib/utils";
import { StopFollowing } from "../family-parts";

export const metadata: Metadata = { title: "Your child’s progress" };

const CARD = "rounded-3xl bg-card p-5 shadow-soft";
const BACK = { href: "/family", label: "Family" };
type Props = PageProps<"/family/[linkId]">;

export default function ChildPage({ params }: Props) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense fallback={<LoadingDetail />}>
        <Child params={params} />
      </Suspense>
    </main>
  );
}

async function Child({ params }: Pick<Props, "params">) {
  const user = await requireUser();
  const { linkId } = await params;
  if (!isUuid(linkId)) notFound();
  const child = await loadChild(user.id, linkId);
  if (!child) {
    const { children } = await loadFamily(user.id);
    const waiting = children.find(({ id }) => id === linkId);
    if (!waiting) notFound();
    return (
      <DetailPage back={BACK} title={waiting.name}>
        <section className={cn(CARD, "flex flex-col gap-2")}>
          <h2 className="font-medium">Waiting for {waiting.name} to say yes</h2>
          <p className="text-muted-foreground">
            In their own account, they open Settings, then Family, and tap “Yes, show them”.
          </p>
        </section>
        <StopFollowing id={linkId} name={waiting.name} isAccepted={false} />
      </DetailPage>
    );
  }
  const { name, days, topics, badges, today } = child;
  return (
    <DetailPage
      back={BACK}
      title={name}
      about={`${name} knows that you see this, and can end it at any time.`}
    >
      <StudyDays name={name} days={days} today={today} />
      <section className={CARD}>
        <h2 className="font-medium">Topics</h2>
        {topics.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Topics appear here after a quiz or flashcards.
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              New is just started, Learning is on the way, and Strong is good results on two days.
              Ask {name} to explain a topic to you. It helps them to remember it.
            </p>
            <TopicsBySubject topics={topics}>
              {(topic) => (
                <li key={topic.id} className="flex min-h-12 items-center justify-between gap-3">
                  <span className="wrap-anywhere">{topic.name}</span>
                  <LevelBadge level={topic.level} />
                </li>
              )}
            </TopicsBySubject>
          </>
        )}
      </section>
      <section className={CARD}>
        <h2 className="font-medium">Badges</h2>
        {badges.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {name} earns one for each topic that becomes Strong.
          </p>
        ) : (
          <BadgeList badges={badges} />
        )}
      </section>
      <StopFollowing id={linkId} name={name} isAccepted />
    </DetailPage>
  );
}

/** Four weeks, one in each row. Never says anything about the other days. */
function StudyDays({ name, days, today }: { name: string; days: string[]; today: string }) {
  const weeks = lastFourWeeks(days, today);
  const studied = weeks.filter(({ isStudied }) => isStudied);
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString("en", { ...options, timeZone: "UTC" });
  return (
    <section className={cn(CARD, "flex flex-col gap-3")}>
      <h2 className="font-medium">Study days</h2>
      <p>
        {studied.length === 0
          ? `The days ${name} studies will appear here.`
          : `${name} studied on ${studied.length} of the last ${SHOWN_DAYS} days.`}
      </p>
      <div aria-hidden className="grid max-w-sm grid-cols-7 gap-x-1.5 gap-y-2 text-center text-xs">
        {weeks.slice(-7).map(({ day }) => (
          <span key={day}>{format(day, { weekday: "short" })}</span>
        ))}
        {weeks.map(({ day, isStudied }) => (
          <span
            key={day}
            className={cn(
              "grid size-8 place-items-center justify-self-center rounded-full",
              isStudied ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            {isStudied ? <CheckIcon className="size-4" /> : Number(day.slice(8))}
          </span>
        ))}
      </div>
      {studied.length > 0 && (
        <p className="sr-only">
          {studied.map(({ day }) => format(day, { day: "numeric", month: "long" })).join(", ")}
        </p>
      )}
    </section>
  );
}
