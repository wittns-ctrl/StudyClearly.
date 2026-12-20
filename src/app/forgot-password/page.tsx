import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requestPasswordReset } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { AuthForm } from "@/components/auth-form";
import { Notice } from "@/components/form-message";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <AuthCard title="Reset your password" description="We will email you a link to choose a new one.">
      <Suspense fallback={null}>
        <LinkNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm
        action={requestPasswordReset}
        submitLabel="Send reset link"
        sentMessage="If this address has an account, a reset link is on its way. Open it on this device."
      />
      <Link href="/login" className="py-2 text-sm underline underline-offset-4">
        Back to log in
      </Link>
    </AuthCard>
  );
}

async function LinkNotice({ searchParams }: Pick<PageProps<"/forgot-password">, "searchParams">) {
  const { notice } = await searchParams;
  if (notice !== "link") return null;
  return (
    <Notice>
      That link did not work. It may have expired, or been opened in a different browser. Ask for a
      new one and open it in this browser.
    </Notice>
  );
}
