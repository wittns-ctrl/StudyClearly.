import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FamilyNotice } from "@/components/family-notice";
import { BandPage, LoadingCard } from "@/components/page-band";
import { BadgeList, LevelBadge, TopicsBySubject } from "@/components/progress-parts";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { levelHint, nextStep, type NextStep, type TopicProgress } from "@/lib/progress";
import { getProgress, type Badge } from "@/lib/study-progress";
import { cn } from "@/lib/utils";
import { DailyGoal } from "./daily-goal";
import { TopicQuizButton } from "./topic-quiz-button";

export const metadata: Metadata = { title: "Progress" };

const CARD = "rounded-3xl bg-card p-5 shadow-soft";

export default function ProgressPage() {
  return (
    <BandPage title="Progress">
      <Suspense fallback={<LoadingCard />}>
        <ProgressMap />
      </Suspense>
    </BandPage>
  );
}

async function ProgressMap() {
  const user = await requireUser();
  const { topics, history, badges, goal, today } = await getProgress(user.id);
  return (
    <>
      <NextStepCard step={nextStep(topics, today)} isFirst={topics.length === 0} />
      <DailyGoal goal={goal} history={history} today={today} />
      {topics.length > 0 && <Topics topics={topics} />}
      <Badges badges={badges} />
      <Suspense fallback={null}>
        <FamilyNotice userId={user.id} />
      </Suspense>
    </>
  );
}

function NextStepCard({ step, isFirst }: { step: NextStep; isFirst: boolean }) {
  const { title, text } =
    step.kind === "review"
      ? {
          title: `Review ${step.cards} ${step.cards === 1 ? "card" : "cards"}`,
          text: "A quick review now helps you remember for longer. It is free.",
        }
      : step.kind === "quiz"
        ? {
            title: `${step.again ? "Try the quiz again" : "Take the quiz"}: ${step.topic}`,
            text: step.again
              ? "A second go on another day helps it stick. It is free."
              : "Five quick questions show what you know. It is free.",
          }
        : isFirst
          ? {
              title: "Ask your first question",
              text: "Then tap Quiz me on this or Make flashcards. Your topics will appear here.",
            }
          : {
              title: "Learn something new",
              text: "You are up to date. Ask about the next thing you want to understand.",
            };
  return (
    <section
      aria-label="Next step"
      className={cn(CARD, "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between")}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-brand-text">Next step</p>
        <h2 className="mt-0.5 text-lg font-semibold wrap-anywhere">{title}</h2>
        <p className="text-muted-foreground">{text}</p>
      </div>
      {step.kind === "quiz" ? (
        <TopicQuizButton quizId={step.quizId} topic={step.topic} label="Start the quiz" />
      ) : (
        <Link
          href={step.kind === "review" ? "/flashcards/review" : "/"}
          className={buttonVariants({ size: "lg" })}
        >
          {step.kind === "review" ? "Start reviewing" : "Ask a question"}
        </Link>
      )}
    </section>
  );
}

function Topics({ topics }: { topics: TopicProgress[] }) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">Your topics</h2>
      <p className="text-sm text-muted-foreground">
        Tap a topic to practise it, or{" "}
        <Link href="/exams/mock/new" className="inline-block py-1 underline underline-offset-4">
          take a mock exam
        </Link>
        .
      </p>
      <TopicsBySubject topics={topics}>
        {(topic) => <Topic key={topic.id} topic={topic} />}
      </TopicsBySubject>
    </section>
  );
}

function Topic({ topic }: { topic: TopicProgress }) {
  const facts = [
    topic.quizScore !== null && `Score ${topic.quizScore}%`,
    topic.cards > 0 && `${topic.cards} ${topic.cards === 1 ? "card" : "cards"}`,
  ].filter(Boolean);
  return (
    <li>
      <details>
        <summary className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="wrap-anywhere">{topic.name}</span>
            {facts.length > 0 && (
              <span className="text-sm text-muted-foreground">{facts.join(" · ")}</span>
            )}
          </span>
          <LevelBadge level={topic.level} />
        </summary>
        <div className="flex flex-col gap-3 pt-1 pb-4">
          <p className="text-sm">{levelHint(topic)}</p>
          <div className="flex flex-wrap gap-2">
            {topic.quizId && (
              <TopicQuizButton
                quizId={topic.quizId}
                topic={topic.name}
                label={topic.quizTakenOn ? "Take the quiz again" : "Take the quiz"}
                variant="outline"
              />
            )}
            {topic.cards > 0 && (
              <Link
                href={`/flashcards/${topic.id}`}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "text-sm")}
              >
                See the cards
              </Link>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}

function Badges({ badges }: { badges: Badge[] }) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">Badges</h2>
      {badges.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">
          You earn one for each topic that becomes Strong, and you keep it for good.
        </p>
      ) : (
        <BadgeList badges={badges} />
      )}
    </section>
  );
}
