import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/account";
import { Greeting } from "@/components/greeting";
import { LogoMark } from "@/components/logo";
import { PageBand } from "@/components/page-band";
import { QuestionsRing } from "@/components/questions-ring";
import { GuestBar } from "@/components/site-header";
import { GuestChat } from "./guest-chat";
import { NewChat } from "./new-chat";
import { AskScenery, WelcomeHero, WelcomeSections } from "./welcome";

export default function HomePage() {
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense
        fallback={
          <div className="grid min-h-dvh place-items-center">
            <LogoMark className="size-14 animate-pulse" />
            <p className="sr-only">Loading…</p>
          </div>
        }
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
      <GuestChat hero={<WelcomeHero />} scenery={<AskScenery />} topBar={<GuestBar inChat />}>
        <WelcomeSections />
      </GuestChat>
    );
  }
  if (!profile.onboarded) redirect("/onboarding");
  const { educationLevel, learningStyles } = profile;
  return (
    <NewChat
      accountPreferences={{ educationLevel, learningStyles }}
      hero={
        <PageBand className="pb-32 sm:pt-14 sm:pb-36">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <h1 className="text-4xl font-medium tracking-tight sm:text-5xl">
                <Greeting />
              </h1>
              <p className="sm:text-lg">What do you want to understand today?</p>
            </div>
            <Suspense fallback={<div className="size-24 shrink-0" />}>
              <QuestionsRing userId={user.id} />
            </Suspense>
          </div>
        </PageBand>
      }
    />
  );
}
