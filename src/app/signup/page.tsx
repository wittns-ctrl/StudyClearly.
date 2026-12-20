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
        sentMessage="Open the link we sent to finish creating your account. No email? You may already have an account."
      />
      <p className="text-sm">
        Already have an account?{" "}
        <Link href="/login" className="inline-block py-2 underline underline-offset-4">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
