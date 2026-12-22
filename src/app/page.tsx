import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/account";
import { Greeting } from "@/components/greeting";
import { LegalLinks } from "@/components/legal-links";
import { LogoOrb } from "@/components/logo";
import { GuestChat } from "./guest-chat";
import { NewChat } from "./new-chat";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:py-10">
      <div className="flex flex-col gap-1 text-center sm:gap-2">
        <LogoOrb />
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
          <Greeting />
        </h1>
        <p className="text-muted-foreground">
          What do you want to understand? Get clear answers that fit your level and style.
        </p>
      </div>
      <Suspense
        fallback={<p className="animate-pulse text-center text-muted-foreground">Loading…</p>}
      >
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
