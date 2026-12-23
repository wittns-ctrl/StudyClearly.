import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageBand } from "@/components/page-band";
import { getProfile, requireUser } from "@/lib/account";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Welcome" };

export default function OnboardingPage() {
  return (
    <main className="flex w-full flex-1 flex-col">
      <PageBand className="pb-32 sm:pb-32">
        <p className="text-center text-lg font-medium">Welcome to Sage AI</p>
      </PageBand>
      <div className="relative mx-4 -mt-24 mb-10 rounded-3xl bg-card p-5 shadow-soft sm:mx-auto sm:w-full sm:max-w-md sm:p-6">
        <Suspense fallback={<p>Loading…</p>}>
          <Onboarding />
        </Suspense>
      </div>
    </main>
  );
}

async function Onboarding() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/login");
  if (profile.onboarded) redirect("/");
  return <OnboardingForm />;
}
