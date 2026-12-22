import type { Metadata } from "next";
import Link from "next/link";
import { LegalLinks } from "@/components/legal-links";
import { LegalSection } from "@/components/legal-section";
import { PLANS, QUICK_FIXES_PER_DAY } from "@/lib/plans";

export const metadata: Metadata = { title: "Terms" };

// Draft: the team must review this before launch.
export default function TermsPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Terms of use</h1>
      <div className="flex flex-col gap-6 rounded-3xl bg-card p-5 shadow-soft sm:p-8">
        <p>By using Sage AI, you agree to these terms.</p>
        <LegalSection title="The service">
          <li>Sage AI answers study questions. The answers are written by an AI.</li>
          <li>
            Answers can be wrong. Check anything important, and do not use them as medical, legal or
            financial advice.
          </li>
          <li>We may change or stop parts of the service.</li>
        </LegalSection>
        <LegalSection title="Your account">
          <li>Keep your password to yourself. One account is for one person.</li>
          <li>You can delete your account at any time in Settings.</li>
        </LegalSection>
        <LegalSection title="Using it fairly">
          <li>
            Do not ask for harmful or illegal content, try to break or overload the site, get round
            the daily limits, or resell the answers as a service.
          </li>
          <li>Follow your school&apos;s rules about using AI for homework and exams.</li>
          <li>Attach only files you have the right to use.</li>
          <li>We may close accounts that break these rules.</li>
        </LegalSection>
        <LegalSection title="Paid plans">
          <li>
            Plus is ${PLANS.plus.priceUsd} a month for {PLANS.plus.questionsPerDay} questions a day.
            Pro is ${PLANS.pro.priceUsd} a month for unlimited questions, with a fair-use limit of{" "}
            {PLANS.pro.questionsPerDay} a day. Every plan has {QUICK_FIXES_PER_DAY} quick fixes a
            day. Prices are in US dollars and include tax.
          </li>
          <li>
            Dodo Payments sells the plans as our reseller, so its own terms also apply to the
            payment and its name may appear on your card statement.
          </li>
          <li>
            Plans renew every month until you cancel. You can cancel on the Plans page, and keep the
            plan until the end of the month you paid for.
          </li>
          <li>If you are under 18, ask a parent or guardian before you pay.</li>
          <li>
            See also our{" "}
            <Link href="/refunds" className="underline underline-offset-4">
              refund policy
            </Link>
            .
          </li>
        </LegalSection>
      </div>
      <LegalLinks />
    </main>
  );
}
