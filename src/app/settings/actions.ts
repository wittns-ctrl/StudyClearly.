"use server";

import { redirect } from "next/navigation";
import { requireUser, savePreferences } from "@/lib/account";
import { parsePreferences } from "@/lib/preferences";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { error?: string; saved?: boolean };

export async function updatePreferences(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser();
  const preferences = parsePreferences(formData);
  if (!preferences) return { error: "Choose from the options shown." };

  const saved = await savePreferences(user.id, preferences);
  return saved ? { saved: true } : { error: "Could not save your choices. Please try again." };
}

export async function deleteAccount(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireUser();
  if (String(formData.get("confirmation")).trim().toUpperCase() !== "DELETE") {
    return { error: "Type DELETE to confirm." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_account");
  if (error) {
    console.error("Could not delete account:", error.message);
    return { error: "Could not delete your account. Please try again." };
  }
  // The account is gone; this clears the session cookies in this browser.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
