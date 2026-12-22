import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/account";
import { LegalLinks } from "@/components/legal-links";
import { GuestChat } from "./guest-chat";
import { NewChat } from "./new-chat";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">What do you want to understand?</h1>
        <p className="text-muted-foreground">Clear answers that fit your level and style.</p>
      </div>
      <Suspense fallback={<p>Loading…</p>}>
        <Start />
      </Suspense>
    </main>
  );
}

async function Start() {
  const user = await getUser();
  const profile = user && (await getProfile(user.id));
  // No profile means the account was deleted on another device.
  if (!profile) {
    return (
      <>
        <GuestChat />
        <LegalLinks />
      </>
    );
  }
  if (!profile.onboarded) redirect("/onboarding");
  const { educationLevel, learningStyles } = profile;
  return <NewChat accountPreferences={{ educationLevel, learningStyles }} />;
}
