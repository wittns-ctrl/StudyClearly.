import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { LocalDate } from "@/components/local-date";
import { buttonVariants } from "@/components/ui/button";
import { getProfile, requireUser } from "@/lib/account";
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";
import { DeleteAccount } from "./delete-account";
import { PreferencesForm } from "./preferences-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-8 px-4 py-8">
      <h1 className="text-xl font-semibold">Settings</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Settings />
      </Suspense>
    </main>
  );
}

async function Settings() {
  const user = await requireUser();
  const [profile, current] = await Promise.all([getProfile(user.id), getPlan(user.id)]);
  if (!profile) redirect("/login");

  return (
    <>
      <p className="text-sm break-all text-muted-foreground">Signed in as {user.email}</p>
      <PreferencesForm
        educationLevel={profile.educationLevel}
        learningStyles={profile.learningStyles}
      />
      <section className="flex flex-col gap-3 border-t pt-6">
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
