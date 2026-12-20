import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Preferences } from "@/lib/preferences";
import { createClient } from "@/lib/supabase/server";

export type User = { id: string; email: string };
export type Profile = Preferences & { onboarded: boolean };

/** The signed-in user, or null for a guest. Verifies the session token. */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  return { id: data.claims.sub, email: data.claims.email ?? "" };
});

export async function requireUser(): Promise<User> {
  return (await getUser()) ?? redirect("/login");
}

/** The signed-in user's profile, or null if the account no longer exists. */
export async function getProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("education_level, learning_styles, onboarded_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load the profile", { cause: error });
  if (!data) return null;
  return {
    educationLevel: data.education_level,
    learningStyles: data.learning_styles,
    onboarded: data.onboarded_at !== null,
  };
}

/** Saves preferences to the user's own profile. Returns false if nothing was saved. */
export async function savePreferences(
  userId: string,
  preferences: Preferences,
  { finishOnboarding = false } = {},
): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      education_level: preferences.educationLevel,
      learning_styles: preferences.learningStyles,
      ...(finishOnboarding && { onboarded_at: new Date().toISOString() }),
    })
    .eq("id", userId)
    .select("id")
    .single();
  if (error) console.error("Could not save preferences:", error.message);
  return !error;
}
