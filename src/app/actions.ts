"use server";

import { cookies } from "next/headers";
import { getUser } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

export type AskState =
  | { status: "idle" }
  | { status: "answered"; question: string; guestQuestionsLeft: number | null }
  | { status: "limit" }
  | { status: "error"; message: string };

const GUEST_COOKIE = "guest_id";
const ONE_YEAR = 60 * 60 * 24 * 365;
const MAX_QUESTION_LENGTH = 2000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Placeholder for the real chat (Unit 2). Only the guest limit is final.
export async function askQuestion(_state: AskState, formData: FormData): Promise<AskState> {
  const question = String(formData.get("question") ?? "").trim();
  if (!question) return { status: "error", message: "Type a question first." };
  if (question.length > MAX_QUESTION_LENGTH) {
    return { status: "error", message: "That question is too long. Please shorten it." };
  }

  if (await getUser()) {
    return { status: "answered", question, guestQuestionsLeft: null };
  }

  const supabase = await createClient();
  const { data: left, error } = await supabase.rpc("consume_guest_question", {
    p_guest_id: await getGuestId(),
  });
  if (error) {
    console.error("Could not count guest question:", error.message);
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  if (left === null) return { status: "limit" };
  return { status: "answered", question, guestQuestionsLeft: left };
}

async function getGuestId() {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE)?.value;
  if (existing && UUID.test(existing)) return existing;

  const id = crypto.randomUUID();
  cookieStore.set(GUEST_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ONE_YEAR,
    path: "/",
  });
  return id;
}
