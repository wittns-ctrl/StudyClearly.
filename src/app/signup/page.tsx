import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign up" };

export default function SignUpPage() {
  return (
    <AuthCard title="Create a free account" description="All you need is an email and a password.">
      <AuthForm
        action={signUp}
        submitLabel="Sign up"
        password={{ label: "Password", isNew: true }}
        sentMessage="Open the link in the newest email to finish creating your account. Signed up with this address before? Your first password still applies. If you have forgotten it, go to Log in and choose Forgot your password."
      />
      <p className="text-sm">
        Already have an account?{" "}
        <Link href="/login" className="inline-block py-2 underline underline-offset-4">
          Log in
        </Link>
      </p>
      <Link href="/privacy" className="py-2 text-sm underline underline-offset-4">
        How we handle your data
      </Link>
    </AuthCard>
  );
}
