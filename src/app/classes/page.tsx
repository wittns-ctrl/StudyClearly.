import { SchoolIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { getTeacherState, listClasses, type ClassSummary } from "@/lib/classes";

export const metadata: Metadata = { title: "Classes" };

export default function ClassesPage() {
  return (
    <BandPage title="Classes">
      <Suspense fallback={<LoadingCard />}>
        <Classes />
      </Suspense>
    </BandPage>
  );
}

const plural = (number: number, one: string, more: string) =>
  `${number} ${number === 1 ? one : more}`;

async function Classes() {
  const user = await requireUser();
  const [classes, teacher] = await Promise.all([listClasses(user.id), getTeacherState(user.id)]);
  const teaches = teacher?.status === "approved";
  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
        {classes.length === 0 && !teaches && (
          <>
            <SchoolIcon aria-hidden className="size-6 text-brand" />
            <h2 className="font-medium">Join your teacher’s class</h2>
            <p className="text-muted-foreground">
              Your teacher gives you a code. Then you can take the quizzes of your class here, for
              free.
            </p>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {teaches && (
            <Link href="/classes/new" className={buttonVariants({ size: "lg" })}>
              Start a class
            </Link>
          )}
          <Link
            href="/classes/join"
            className={buttonVariants({ size: "lg", variant: teaches ? "outline" : "default" })}
          >
            Join with a code
          </Link>
        </div>
      </section>
      <ClassList title="Your classes" classes={classes.filter((one) => !one.is_mine)} />
      <ClassList title="Classes you teach" classes={classes.filter((one) => one.is_mine)} />
      {!teaches && (
        <p className="px-5 text-sm text-muted-foreground">
          Are you a teacher?{" "}
          <Link href="/classes/new" className="underline underline-offset-4">
            {teacher ? "See your request" : "Ask to start a class"}
          </Link>
        </p>
      )}
    </>
  );
}

function ClassList({ title, classes }: { title: string; classes: ClassSummary[] }) {
  if (classes.length === 0) return null;
  return (
    <section className="rounded-3xl bg-card px-5 pt-5 pb-2 shadow-soft">
      <h2 className="font-medium">{title}</h2>
      <ul className="divide-y">
        {classes.map(({ id, name, teacher, is_mine, learners, quizzes, to_do }) => (
          <li key={id}>
            <Link
              href={`/classes/${id}`}
              className="flex items-center gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-medium wrap-anywhere">{name}</span>
                <span className="text-sm wrap-anywhere text-muted-foreground">
                  {is_mine
                    ? `${plural(learners ?? 0, "learner", "learners")} · ${plural(quizzes, "quiz", "quizzes")}`
                    : teacher}
                </span>
              </span>
              {to_do > 0 && (
                <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-text">
                  {plural(to_do, "new quiz", "new quizzes")}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
