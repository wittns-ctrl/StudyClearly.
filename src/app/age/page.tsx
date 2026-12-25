import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Em } from "@/components/accents";
import { DeleteAccount } from "@/components/delete-account";
import { ForestPage } from "@/components/forest-page";
import { LogOutButton } from "@/components/log-out-button";
import { requireSession } from "@/lib/account";
import { loadAccess } from "@/lib/ages";
import { getPlan } from "@/lib/subscriptions";
import { AgeForm } from "./age-form";
import { ParentForm, WaitingForParent } from "./parent-form";

export const metadata: Metadata = { title: "Your age" };

/** Where an account waits until it may be used. */
export default function AgePage() {
  return (
    <ForestPage
      heading={
        <>
          Welcome to <Em>Sage</Em>
        </>
      }
    >
      <Suspense fallback={<p className="rounded-3xl bg-card p-5 shadow-soft sm:p-6">Loading…</p>}>
        <Step />
      </Suspense>
    </ForestPage>
  );
}

async function Step() {
  const session = await requireSession();
  if (session.state === "ready") redirect("/");
  const access = await loadAccess(session.id);
  if (access?.age === "under_13") {
    return (
      <Locked userId={session.id}>
        <h1 className="text-xl font-semibold">Sage is for learners of 13 and over</h1>
        <p>
          You cannot have an account yet. We are sorry. We delete this account and everything in it
          after 7 days, or now if you choose that below.
        </p>
        <p>Was it a mistake? Ask an adult to write to us before then, on the Contact page.</p>
      </Locked>
    );
  }
  if (!access || access.isOver) {
    return (
      <Card>
        <AgeForm />
      </Card>
    );
  }
  // The token is older than the answer.
  if (access.age !== "13_15" || access.parent === "agreed") redirect("/age/continue");
  return (
    <Locked userId={session.id}>
      {access.sentTo && access.parent === "waiting" ? (
        <WaitingForParent sentTo={access.sentTo} />
      ) : (
        <>
          <h1 className="text-xl font-semibold">Ask your parent or guardian</h1>
          <p>
            {access.parent === "refused"
              ? "Your parent or guardian said no, so you cannot use your account. Talk with them first. Then you can ask again."
              : "You are under 16, so an adult who takes care of you has to agree first. We send them an email with a link."}
          </p>
          <ParentForm />
        </>
      )}
    </Locked>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft sm:p-6">{children}</div>
  );
}

/** Leaving and deleting must always be possible. */
async function Locked({ userId, children }: { userId: string; children: React.ReactNode }) {
  const { plan, autoRenew } = await getPlan(userId);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        {children}
        <div className="border-t pt-4">
          <LogOutButton />
        </div>
      </Card>
      <DeleteAccount hasPaidPlan={plan !== "free" && autoRenew} />
    </div>
  );
}
