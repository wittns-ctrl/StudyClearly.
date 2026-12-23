import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Em } from "@/components/accents";
import { ForestPage } from "@/components/forest-page";
import { getProfile, requireUser } from "@/lib/account";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Welcome" };

export default function OnboardingPage() {
  return (
    <ForestPage
      heading={
        <>
          Welcome to <Em>Sage</Em>
        </>
      }
    >
      <div className="rounded-3xl bg-card p-5 shadow-soft sm:p-6">
        <Suspense fallback={<p>Loading…</p>}>
          <Onboarding />
        </Suspense>
      </div>
    </ForestPage>
  );
}

async function Onboarding() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/login");
  if (profile.onboarded) redirect("/");
  return <OnboardingForm />;
}
