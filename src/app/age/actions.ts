"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/account";
import { findAgeGroup, readAccess } from "@/lib/age";
import { askParent, saveAgeGroup } from "@/lib/ages";
import { createClient } from "@/lib/supabase/server";

export type AgeState = { error?: string };

const FAILED = "Something went wrong. Please try again.";

/** Gets a new log-in token, which holds the newest state. True if the account may be used. */
async function renewAccess(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.refreshSession();
  return readAccess(data.session?.user.app_metadata).state === "ready";
}

export async function chooseAge(id: string): Promise<AgeState> {
  const { id: userId } = await requireSession();
  const group = findAgeGroup(id);
  if (!group) return { error: "Choose from the options shown." };
  try {
    // False means that another tab was first. The page then shows what counts.
    await saveAgeGroup(userId, group.id);
  } catch (error) {
    console.error("Could not save an age:", error instanceof Error ? error.message : error);
    return { error: FAILED };
  }
  if (await renewAccess()) redirect("/");
  refresh();
  return {};
}

export async function askParentAction(_state: AgeState, formData: FormData): Promise<AgeState> {
  const { id: userId } = await requireSession();
  const email = String(formData.get("email") ?? "").trim();
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) || email.length > 254) {
    return { error: "Enter a valid email address." };
  }
  try {
    const result = await askParent(userId, email);
    if (result === "own") {
      return { error: "This is your own address. Type the address of your parent or guardian." };
    }
    if (result === "limit") return { error: "Sage sent 3 emails today. Try again tomorrow." };
    if (result === "failed") return { error: "The email could not be sent. Try again later." };
  } catch (error) {
    console.error("Could not ask a parent:", error instanceof Error ? error.message : error);
    return { error: FAILED };
  }
  refresh();
  return {};
}

export async function checkAnswer(): Promise<AgeState> {
  await requireSession();
  if (await renewAccess()) redirect("/");
  refresh();
  return { error: "There is no answer yet." };
}
