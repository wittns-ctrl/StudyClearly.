"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, savePreferences } from "@/lib/account";
import { cancelSubscriptions, paymentsReady } from "@/lib/flutterwave";
import { deleteUserUploads } from "@/lib/uploads";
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
  if (!saved) return { error: "Could not save your choices. Please try again." };
  // New chats start from these choices, so drop any prefetched home page.
  revalidatePath("/");
  return { saved: true };
}

export async function deleteAccount(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser();
  if (String(formData.get("confirmation")).trim().toUpperCase() !== "DELETE") {
    return { error: "Type DELETE to confirm." };
  }
  // Stop card renewals first, or Flutterwave would keep charging a deleted account.
  if (paymentsReady()) {
    try {
      await cancelSubscriptions(user.email);
    } catch (error) {
      console.error("Could not cancel renewal:", error instanceof Error ? error.message : error);
      return {
        error: "Could not cancel your plan's renewal, so nothing was deleted. Please try again.",
      };
    }
  }

  // Stored files are not removed with the database rows, so remove them first.
  try {
    await deleteUserUploads(user.id);
  } catch (error) {
    console.error("Could not delete uploads:", error instanceof Error ? error.message : error);
    return { error: "Could not delete your account. Please try again." };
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
