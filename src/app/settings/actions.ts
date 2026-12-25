"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireSession, requireUser, savePreferences } from "@/lib/account";
import { endUserSubscription } from "@/lib/payments";
import { deleteUserPictures, emptyPictureTrash } from "@/lib/pictures";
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
  // Also for accounts that may not be used, such as those of children under 13.
  const user = await requireSession();
  if (String(formData.get("confirmation")).trim().toUpperCase() !== "DELETE") {
    return { error: "Type DELETE to confirm." };
  }
  // End the subscription first, or Dodo would keep charging a deleted account.
  try {
    await endUserSubscription(user.id);
  } catch (error) {
    console.error("Could not end the plan:", error instanceof Error ? error.message : error);
    return {
      error: "Could not cancel your plan's renewal, so nothing was deleted. Please try again.",
    };
  }

  // Stored files are not removed with the database rows, so remove them first.
  try {
    await Promise.all([deleteUserUploads(user.id), deleteUserPictures(user.id)]);
  } catch (error) {
    console.error("Could not delete files:", error instanceof Error ? error.message : error);
    return { error: "Could not delete your account. Please try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_account");
  if (error) {
    console.error("Could not delete account:", error.message);
    return { error: "Could not delete your account. Please try again." };
  }
  after(emptyPictureTrash);
  // The account is gone; this clears the session cookies in this browser.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
