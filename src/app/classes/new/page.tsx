import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { getTeacherState } from "@/lib/classes";
import { AskToTeachForm, NewClassForm } from "../class-forms";

export const metadata: Metadata = { title: "Start a class" };

export default function NewClassPage() {
  return (
    <BandPage title="Start a class" width="max-w-xl">
      <Suspense fallback={<LoadingCard />}>
        <Start />
      </Suspense>
    </BandPage>
  );
}

async function Start() {
  const user = await requireUser();
  const teacher = await getTeacherState(user.id);
  return (
    <section className="flex flex-col gap-5 rounded-3xl bg-card p-5 shadow-soft">
      {teacher?.status === "approved" ? (
        <NewClassForm />
      ) : teacher?.status === "refused" ? (
        <>
          <h2 className="font-medium">We could not say yes</h2>
          <p className="text-muted-foreground">
            The Sage team could not confirm that you are a teacher. Is that a mistake?{" "}
            <Link href="/contact" className="underline underline-offset-4">
              Write to us
            </Link>
            .
          </p>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h2 className="font-medium">
              {teacher ? "Waiting for the Sage team" : "First, tell us who you are"}
            </h2>
            <p className="text-muted-foreground">
              {teacher
                ? "A person checks your request. Look here again in a day or two. You can still correct it."
                : "To keep learners safe, a person from the Sage team checks every teacher before a class can start. They see your name, your school and your email address."}
            </p>
          </div>
          <AskToTeachForm name={teacher?.name ?? ""} school={teacher?.school ?? ""} />
        </>
      )}
    </section>
  );
}
