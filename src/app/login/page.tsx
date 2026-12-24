import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { logIn } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { AuthForm } from "@/components/auth-form";
import { Notice } from "@/components/form-message";
import { GoogleButton } from "@/components/google-button";

export const metadata: Metadata = { title: "Log in" };

export default function LogInPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard title="Log in">
      <Suspense fallback={null}>
        <LinkNotice searchParams={searchParams} />
      </Suspense>
      <GoogleButton />
      <AuthForm
        action={logIn}
        submitLabel="Log in"
        password={{ label: "Password", isNew: false }}
      />
      <div className="flex flex-col text-sm">
        <Link href="/forgot-password" className="py-2 underline underline-offset-4">
          Forgot your password?
        </Link>
        <Link href="/signup" className="py-2 underline underline-offset-4">
          Create a free account
        </Link>
      </div>
    </AuthCard>
  );
}

async function LinkNotice({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { notice } = await searchParams;
  if (notice === "confirmed") {
    return <Notice>Thanks for opening the link. Log in to continue.</Notice>;
  }
  if (notice === "google-cancelled") {
    return <Notice>Google sign-in was cancelled. Try again, or use your email.</Notice>;
  }
  if (notice === "google-has-account") {
    return (
      <Notice>
        This inbox may already have an account under another spelling, such as with dots or a +. Log
        in with the address you used first.
      </Notice>
    );
  }
  if (notice === "google-failed") {
    return <Notice>Google sign-in did not work. Try again, or use your email.</Notice>;
  }
  return null;
}
