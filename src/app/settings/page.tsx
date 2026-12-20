import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, requireUser } from "@/lib/account";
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
  const profile = await getProfile(user.id);
  if (!profile) redirect("/login");

  return (
    <>
      <p className="text-sm break-all text-muted-foreground">Signed in as {user.email}</p>
      <PreferencesForm
        educationLevel={profile.educationLevel}
        learningStyles={profile.learningStyles}
      />
      <DeleteAccount />
    </>
  );
}
