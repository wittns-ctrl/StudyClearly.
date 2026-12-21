"use server";

import type { AuthError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; email?: string; sent?: boolean };

const MIN_PASSWORD_LENGTH = 8;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function errorMessage(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "The email or password is not correct.";
    case "email_not_confirmed":
      return "Confirm your email first. If you can't find the link, choose Forgot your password to get a new one.";
    case "email_address_invalid":
    case "validation_failed":
      return "Enter a valid email address.";
    case "weak_password":
      return "Choose a stronger password.";
    case "same_password":
      return "Choose a password that is different from your old one.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries. Please wait a few minutes and try again.";
    default:
      console.error("Auth error:", error.code, error.message);
      return "Something went wrong. Please try again.";
  }
}

function readEmail(formData: FormData) {
  return String(formData.get("email") ?? "").trim();
}

function readPassword(formData: FormData) {
  return String(formData.get("password") ?? "");
}

export async function signUp(_state: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  const password = readPassword(formData);
  if (!email) return { error: "Enter your email address." };
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { email, error: `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.` };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${SITE_URL}/auth/confirm?type=email` },
  });
  // Show the same result for a known address, so nobody can check who has an account.
  if (error && error.code !== "user_already_exists") {
    return { email, error: errorMessage(error) };
  }
  return { email, sent: true };
}

export async function logIn(_state: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  const password = readPassword(formData);
  if (!email || !password) return { email, error: "Enter your email and password." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { email, error: errorMessage(error) };

  const profile = await getProfile(data.user.id);
  redirect(profile?.onboarded ? "/" : "/onboarding");
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

export async function requestPasswordReset(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = readEmail(formData);
  if (!email) return { error: "Enter your email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${SITE_URL}/auth/confirm?type=recovery`,
  });
  if (error) return { email, error: errorMessage(error) };
  return { email, sent: true };
}

export async function resetPassword(_state: AuthState, formData: FormData): Promise<AuthState> {
  await requireUser();
  const password = readPassword(formData);
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.` };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: errorMessage(error) };

  // Anyone still signed in with the old password is signed out.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/");
}
