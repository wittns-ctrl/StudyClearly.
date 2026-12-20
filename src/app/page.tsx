import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/account";
import { QuestionBox } from "./question-box";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">What do you want to understand?</h1>
        <p className="text-muted-foreground">Clear answers that fit your level and style.</p>
        <Suspense fallback={null}>
          <Welcome />
        </Suspense>
      </div>
      <QuestionBox />
    </main>
  );
}

// Guests see their limit; new accounts are sent to onboarding first.
async function Welcome() {
  const user = await getUser();
  if (!user) {
    return <p className="text-sm">Try 3 questions without an account.</p>;
  }
  const profile = await getProfile(user.id);
  if (profile && !profile.onboarded) redirect("/onboarding");
  return null;
}
