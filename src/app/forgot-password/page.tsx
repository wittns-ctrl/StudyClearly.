import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requestPasswordReset } from "@/app/auth/actions";
import { AuthCard } from "@/components/auth-card";
import { AuthForm } from "@/components/auth-form";
import { Notice } from "@/components/form-message";
import { getUser } from "@/lib/account";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <AuthCard
      title="Get a new link"
      description="We will email you a link to choose a new password."
    >
      <Suspense fallback={null}>
        <LinkNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm
        action={requestPasswordReset}
        submitLabel="Send link"
        sentMessage="If this address has an account, a link is on its way. Open the newest email, in this browser."
      />
      <Suspense fallback={null}>
        <BackLink />
      </Suspense>
    </AuthCard>
  );
}

/** Signed-in learners come here from Settings. */
async function BackLink() {
  const user = await getUser();
  return (
    <Link
      href={user ? "/settings" : "/login"}
      className="py-2 text-sm underline underline-offset-4"
    >
      {user ? "Back to settings" : "Back to log in"}
    </Link>
  );
}

async function LinkNotice({ searchParams }: Pick<PageProps<"/forgot-password">, "searchParams">) {
  const { notice } = await searchParams;
  if (notice === "confirm") {
    return (
      <Notice>
        That confirmation link no longer works. Only the link in the newest email works, and only
        once. Enter your email to get a new link. It confirms your email and lets you choose your
        password.
      </Notice>
    );
  }
  if (notice !== "link") return null;
  return (
    <Notice>
      That link did not work. It may have expired, or been opened in a different browser. Ask for a
      new one and open it in this browser.
    </Notice>
  );
}
