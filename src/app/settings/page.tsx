import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { LocalDate } from "@/components/local-date";
import { LogOutButton } from "@/components/log-out-button";
import { BandPage, LoadingCard } from "@/components/page-band";
import { ThemePicker } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";
import { getProfile, requireUser } from "@/lib/account";
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";
import { DeleteAccount } from "./delete-account";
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
      <DeleteAccount hasPaidPlan={current.plan !== "free" && current.autoRenew} />
    </>
  );
}
