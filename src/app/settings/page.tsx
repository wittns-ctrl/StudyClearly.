import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { logOut } from "@/app/auth/actions";
import { LocalDate } from "@/components/local-date";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { getProfile, requireUser } from "@/lib/account";
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";
import { DeleteAccount } from "./delete-account";
import { PreferencesForm } from "./preferences-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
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
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm break-all text-muted-foreground">Signed in as {user.email}</p>
        <form action={logOut}>
          <SubmitButton variant="outline">Log out</SubmitButton>
        </form>
      </div>
      <div className="rounded-3xl bg-card p-5 shadow-soft">
        <PreferencesForm
          educationLevel={profile.educationLevel}
          learningStyles={profile.learningStyles}
        />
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
