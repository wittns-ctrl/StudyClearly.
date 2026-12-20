"use server";

import { redirect } from "next/navigation";
import { requireUser, savePreferences } from "@/lib/account";
import { parsePreferences } from "@/lib/preferences";

export type OnboardingState = { error?: string };

export async function finishOnboarding(
  _state: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const user = await requireUser();
  const preferences = parsePreferences(formData);
  if (!preferences) return { error: "Choose from the options shown." };

  const saved = await savePreferences(user.id, preferences, { finishOnboarding: true });
  if (!saved) return { error: "Could not save your choices. Please try again." };
  redirect("/");
}
