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
import { findAgeGroup } from "@/lib/age";
import { PLANS } from "@/lib/plans";
import { countOpenReports, isOnSafetyTeam } from "@/lib/safety";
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
      <section className="flex flex-col gap-2 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="font-medium">Age</h2>
        <p className="text-sm text-muted-foreground">
          {findAgeGroup(user.ageGroup)?.label}. Sage asks again once a year. Is it wrong?{" "}
          <Link href="/contact" className="underline underline-offset-4">
            Write to us
          </Link>
          .
        </p>
      </section>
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
      <DeleteAccount hasPaidPlan={current.plan !== "free" && current.autoRenew} />
    </>
  );
}

/** Only for the people who read reports. */
async function SafetyLink({ user }: { user: User }) {
  if (!(await isOnSafetyTeam(user))) return null;
  const open = await countOpenReports();
  return (
    <section className="flex items-center justify-between gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <div>
        <h2 className="font-medium">Safety</h2>
        <p className="text-sm text-muted-foreground">
          {open === 0 ? "No open reports." : `${open} open ${open === 1 ? "report" : "reports"}.`}
        </p>
      </div>
      <Link href="/safety" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Open
      </Link>
    </section>
  );
}
