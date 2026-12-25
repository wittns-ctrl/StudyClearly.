import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ForestPage } from "@/components/forest-page";
import { LocalDate } from "@/components/local-date";
import { PROVIDER } from "@/lib/ai/settings";
import { getParentRequest } from "@/lib/ages";
import { ParentAnswer, TakeBack } from "./parent-answer";

export const metadata: Metadata = {
  title: "For a parent or guardian",
  robots: { index: false },
  // The address of this page is the key, so it must not be sent to other sites.
  referrer: "no-referrer",
};

const LINK = "underline underline-offset-4";

export default function ParentPage({ params }: PageProps<"/parent/[token]">) {
  return (
    <ForestPage heading="For a parent or guardian">
      <div className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft sm:p-6">
        <Suspense fallback={<p>Loading…</p>}>
          <Question params={params} />
        </Suspense>
      </div>
    </ForestPage>
  );
}

async function Question({ params }: Pick<PageProps<"/parent/[token]">, "params">) {
  const { token } = await params;
  const request = await getParentRequest(token);
  if (!request) {
    return (
      <>
        <h1 className="text-xl font-semibold">This link has ended</h1>
        <p>
          Links work for 7 days, and a newer email replaces an older one. The learner can send a new
          one.
        </p>
      </>
    );
  }
  const learner = <span className="font-medium wrap-anywhere">{request.learner}</span>;
  if (request.status === "agreed") {
    return (
      <>
        <h1 className="text-xl font-semibold">You said yes. Thank you.</h1>
        <p>
          The learner {learner} can use Sage
          {request.answeredAt && (
            <>
              {" "}
              since <LocalDate iso={request.answeredAt} />
            </>
          )}
          . Keep the email: with the same link you can take back your yes.
        </p>
        <TakeBack token={token} />
      </>
    );
  }
  return (
    <>
      <h1 className="text-xl font-semibold">
        {request.status === "refused"
          ? "You said no. The account is closed for the learner."
          : "May this learner use Sage?"}
      </h1>
      <p>
        {request.status === "refused" ? "You can still change your mind about " : "It is about "}
        {learner}, who told us that they are 13 to 15 years old and that you take care of them.
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">What you should know</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          <li>Sage helps with studying: it explains, makes quizzes and helps to plan.</li>
          <li>
            The answers come from an AI made by {PROVIDER === "gemini" ? "Google" : "Mistral"}. They
            can be wrong.
          </li>
          <li>
            We store the learner&apos;s email address, their age group, and what they write and make
            in Sage. Their questions are sent to that AI company.
          </li>
          {PROVIDER === "gemini" && (
            <li>
              Google may use the questions and answers to improve its products, and people at Google
              may read them. Learners should not write private things.
            </li>
          )}
          <li>Learners can delete their account, and everything in it, at any time.</li>
          <li>
            Read more on the pages{" "}
            <Link href="/privacy" className={LINK}>
              Privacy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className={LINK}>
              Terms
            </Link>
            .
          </li>
        </ul>
      </section>
      <ParentAnswer token={token} canRefuse={request.status === "waiting"} />
    </>
  );
}
