import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { readAccess, type AccountState, type AgeGroup } from "@/lib/age";
import type { Preferences } from "@/lib/preferences";
import { createClient } from "@/lib/supabase/server";

export type User = { id: string; email: string; ageGroup: AgeGroup | null };
export type Profile = Preferences & { onboarded: boolean };

/**
 * Whoever is logged in, even if the account may not be used yet. Only for logging out, passwords,
 * the age page and deleting the account; everything else needs getUser or requireUser.
 */
export const getSession = cache(async (): Promise<(User & { state: AccountState }) | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  return {
    id: data.claims.sub,
    email: data.claims.email ?? "",
    ...readAccess(data.claims.app_metadata),
  };
});

export async function requireSession() {
  return (await getSession()) ?? redirect("/login");
}

/**
 * The signed-in user, or null for a guest. Also null until the account may be used: the age
 * question is answered, and a parent agreed if that is needed.
 */
export async function getUser(): Promise<User | null> {
  const session = await getSession();
  return session?.state === "ready" ? session : null;
}

export async function requireUser(): Promise<User> {
  const session = await requireSession();
  return session.state === "ready" ? session : redirect("/age");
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
