import type { Metadata } from "next";
import { Suspense } from "react";
import { resetPassword } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { AuthForm } from "@/components/auth-form";
import { requireSession } from "@/lib/account";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password">
      <Suspense fallback={<p>Loading…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}

async function ResetPasswordForm() {
  await requireSession();
  return (
    <AuthForm
      action={resetPassword}
      submitLabel="Save new password"
      showEmail={false}
      password={{ label: "New password", isNew: true }}
    />
  );
}
