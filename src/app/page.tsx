import { redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/account";
import { ExamAhead } from "@/components/exam-ahead";
import { Greeting } from "@/components/greeting";
import { LogoMark } from "@/components/logo";
import { PageBand } from "@/components/page-band";
import { QuestionsLeft } from "@/components/questions-left";
import { RecentChatsCard } from "@/components/recent-chats";
import { ReviewToday } from "@/components/review-today";
import { GuestBar } from "@/components/site-header";
import { provider } from "@/lib/ai/answer";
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
  // Ready for the first question.
  after(() => provider.connect?.());
  const { educationLevel, learningStyles } = profile;
  return (
    <NewChat
      accountPreferences={{ educationLevel, learningStyles }}
      hero={
        <PageBand width="max-w-4xl" className="pb-28 sm:pt-14 sm:pb-32">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-4xl font-medium tracking-tight sm:text-5xl">
              <Greeting />
            </h1>
            <p className="sm:text-lg">What do you want to understand today?</p>
            <div className="mt-2 flex min-h-8 lg:hidden">
              <Suspense fallback={null}>
                <QuestionsLeft userId={user.id} />
              </Suspense>
            </div>
          </div>
        </PageBand>
      }
      review={
        <Suspense fallback={null}>
          <ExamAhead />
          <ReviewToday />
        </Suspense>
      }
      recent={
        <Suspense fallback={null}>
          <RecentChatsCard />
        </Suspense>
      }
    />
  );
}
