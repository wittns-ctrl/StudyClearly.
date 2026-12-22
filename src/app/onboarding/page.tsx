import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoOrb } from "@/components/logo";
import { getProfile, requireUser } from "@/lib/account";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Welcome" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
      <LogoOrb />
      <div className="rounded-3xl bg-card p-5 shadow-soft sm:p-6">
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
