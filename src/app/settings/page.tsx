import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { LocalDate } from "@/components/local-date";
import { LogOutButton } from "@/components/log-out-button";
import { BandPage, LoadingCard } from "@/components/page-band";
import { ThemePicker } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";
import { getProfile, requireUser, type User } from "@/lib/account";
import { loadFamily } from "@/lib/families";
import { namePeople } from "@/lib/family";
import { PLANS } from "@/lib/plans";
import { countOpenReports, countWaitingTeachers, isOnSafetyTeam } from "@/lib/safety";
import { getPlan } from "@/lib/subscriptions";
import { DeleteAccount } from "@/components/delete-account";
import { PreferencesForm } from "./preferences-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <BandPage width="max-w-xl" title="Settings">
      <Suspense fallback={<LoadingCard />}>
        <Settings />
      </Suspense>
    </BandPage>
  );
}

async function Settings() {
  const user = await requireUser();
  const [profile, current] = await Promise.all([getProfile(user.id), getPlan(user.id)]);
  if (!profile) redirect("/login");

  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <p className="text-sm break-all text-muted-foreground">Signed in as {user.email}</p>
        <LogOutButton />
      </div>
      <Suspense fallback={null}>
        <SafetyLink user={user} />
      </Suspense>
      <div className="rounded-3xl bg-card p-5 shadow-soft">
        <PreferencesForm
          educationLevel={profile.educationLevel}
          learningStyles={profile.learningStyles}
        />
      </div>
      <div className="rounded-3xl bg-card p-5 shadow-soft">
        <ThemePicker />
      </div>
      <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="font-medium">Plan</h2>
        <p className="text-sm text-muted-foreground">
          {PLANS[current.plan].label}
          {current.paidUntil && (
            <>
              {current.autoRenew ? ", renews on " : ", ends on "}
              <LocalDate iso={current.paidUntil} />
            </>
          )}
          .
        </p>
        <Link href="/plans" className={buttonVariants({ variant: "outline", size: "lg" })}>
          {current.plan === "free" ? "See plans" : "Manage plan"}
        </Link>
      </section>
      <section className="flex items-center justify-between gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <div>
          <h2 className="font-medium">Family</h2>
          <p className="text-sm text-muted-foreground">
            <Suspense fallback="Show a parent how you are doing.">
              <FamilyNews userId={user.id} />
            </Suspense>
          </p>
        </div>
        <Link href="/family" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Open
        </Link>
      </section>
      <DeleteAccount hasPaidPlan={current.plan !== "free" && current.autoRenew} />
    </>
  );
}

async function FamilyNews({ userId }: { userId: string }) {
  const { parents, children } = await loadFamily(userId);
  const asking = parents.filter(({ isAccepted }) => !isAccepted);
  if (asking.length > 0) {
    return `${namePeople(asking.map((p) => p.relation))} would like to see your progress.`;
  }
  if (parents.length > 0) {
    return `${namePeople(parents.map((p) => p.relation))} can see your study days, topics and badges.`;
  }
  return children.length > 0
    ? "See how your children are doing."
    : "Show a parent how you are doing, or follow your child.";
}

/** Only for the people who read reports. */
async function SafetyLink({ user }: { user: User }) {
  if (!(await isOnSafetyTeam(user))) return null;
  const [open, teachers] = await Promise.all([countOpenReports(), countWaitingTeachers()]);
  return (
    <section className="flex items-center justify-between gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <div>
        <h2 className="font-medium">Safety</h2>
        <p className="text-sm text-muted-foreground">
          {open === 0 ? "No open reports." : `${open} open ${open === 1 ? "report" : "reports"}.`}
          {teachers > 0 &&
            ` ${teachers} ${teachers === 1 ? "teacher waits" : "teachers wait"} for you.`}
        </p>
      </div>
      <Link href="/safety" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Open
      </Link>
    </section>
  );
}
