import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/form-message";
import { LegalLinks } from "@/components/legal-links";
import { LocalDate } from "@/components/local-date";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";
import { paymentsReady } from "@/lib/dodo";
import { PAID_PLANS, PLANS, QUICK_FIXES_PER_DAY, type PlanId } from "@/lib/plans";
import { getPlan, type CurrentPlan } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";
import { CancelRenewalButton, ChoosePlanButton, ResumeRenewalButton } from "./plan-buttons";

export const metadata: Metadata = { title: "Plans" };

const PAYMENT_NOTICES: Record<string, string> = {
  success: "Payment received. Your new plan is ready to use.",
  failed: "The payment did not go through, and you were not charged. Please try again.",
  pending:
    "We are still confirming your payment with the card provider. Reload this page in a minute.",
  cancelled: "Payment cancelled. You were not charged.",
};

export default function PlansPage({ searchParams }: PageProps<"/plans">) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Plans</h1>
        <p className="text-muted-foreground">
          Paid plans are billed monthly in US dollars, tax included. Cancel any time.
        </p>
      </div>
      <Suspense fallback={<p className="animate-pulse text-muted-foreground">Loading…</p>}>
        <Plans searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Plans({ searchParams }: Pick<PageProps<"/plans">, "searchParams">) {
  const [{ payment }, user] = await Promise.all([searchParams, getUser()]);
  const current: CurrentPlan | null = user ? await getPlan(user.id) : null;
  const notice = typeof payment === "string" ? PAYMENT_NOTICES[payment] : undefined;
  const ready = paymentsReady();

  return (
    <>
      {notice && <Notice>{notice}</Notice>}
      {current && current.plan !== "free" && current.paidUntil && (
        <section className="flex flex-col gap-2 rounded-3xl bg-card p-5 shadow-soft">
          <h2 className="font-medium">Your plan: {PLANS[current.plan].label}</h2>
          <p className="text-sm text-muted-foreground">
            {current.autoRenew ? "Renews on " : "Ends on "}
            <LocalDate iso={current.paidUntil} />
            {current.autoRenew ? `, for $${PLANS[current.plan].priceUsd}.` : ". It will not renew."}
          </p>
          {ready &&
            (current.autoRenew ? (
              <CancelRenewalButton endsOn={<LocalDate iso={current.paidUntil} />} />
            ) : (
              <ResumeRenewalButton />
            ))}
        </section>
      )}
      {!ready && <Notice>Paid plans are coming soon. You can keep using the Free plan.</Notice>}
      <ul className="grid gap-4 md:grid-cols-3">
        {(["free", ...PAID_PLANS] as PlanId[]).map((plan) => (
          <PlanCard key={plan} plan={plan} current={current} ready={ready} />
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Questions reset at midnight UTC. Dodo Payments sells the plans for us: you enter your card
        details on its secure page, and Sage AI never sees or stores them.
      </p>
      <LegalLinks />
    </>
  );
}

function PlanCard({
  plan,
  current,
  ready,
}: {
  plan: PlanId;
  current: CurrentPlan | null;
  ready: boolean;
}) {
  const details = PLANS[plan];
  const isCurrent = current?.plan === plan;
  return (
    <li
      className={cn(
        "flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft",
        isCurrent && "ring-2 ring-brand",
      )}
    >
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center justify-between gap-2 font-semibold">
          {details.label}
          {isCurrent && (
            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand-text font-medium">
              Your plan
            </span>
          )}
        </h2>
        <p>
          <span className="text-4xl font-semibold tracking-tight">${details.priceUsd}</span>
          <span className="text-muted-foreground"> / month</span>
        </p>
      </div>
      <ul className="flex flex-1 list-disc flex-col gap-1 pl-5 text-sm">
        <li>
          {details.unlimited ? "Unlimited questions" : `${details.questionsPerDay} questions a day`}
        </li>
        <li>{QUICK_FIXES_PER_DAY} quick fixes and error explanations a day</li>
        <li>All subjects, the code canvas and saved chats</li>
        {details.unlimited && (
          <li className="text-muted-foreground">
            Fair use: up to {details.questionsPerDay} questions a day
          </li>
        )}
      </ul>
      <PlanAction plan={plan} current={current} ready={ready} />
    </li>
  );
}

function PlanAction({
  plan,
  current,
  ready,
}: {
  plan: PlanId;
  current: CurrentPlan | null;
  ready: boolean;
}) {
  if (plan === "free") {
    return current ? null : (
      <Link href="/signup" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Sign up free
      </Link>
    );
  }
  if (!current) {
    return (
      <Link href="/signup" className={buttonVariants({ size: "lg" })}>
        Sign up to choose {PLANS[plan].label}
      </Link>
    );
  }
  if (current.plan === plan) return null;
  // Pro moves to Plus only after Pro ends; see choosePlan.
  if (current.plan === "pro") return null;
  return (
    <div className="flex flex-col gap-2">
      <ChoosePlanButton plan={plan} disabled={!ready} />
      {current.plan === "plus" && plan === "pro" && (
        <p className="text-xs text-muted-foreground">
          Starts now, in place of Plus. The time left on Plus is taken off the first payment.
        </p>
      )}
    </div>
  );
}
