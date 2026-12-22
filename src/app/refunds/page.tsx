import type { Metadata } from "next";
import { LegalLinks } from "@/components/legal-links";
import { LegalSection } from "@/components/legal-section";
import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata: Metadata = { title: "Refunds" };

const REFUND_DAYS = 7;

// Draft: the team must review this before launch.
export default function RefundsPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Refunds</h1>
      <div className="flex flex-col gap-6 rounded-3xl bg-card p-5 shadow-soft sm:p-8">
        <LegalSection title="When you can get a refund">
          <li>
            If you are not happy with a paid plan, ask within {REFUND_DAYS} days of your first
            payment and we will refund it in full.
          </li>
          <li>If you were charged twice or by mistake, we refund that payment whenever you ask.</li>
          <li>
            Other renewals are not refunded, but you can cancel at any time and keep your plan until
            the end of the month you paid for.
          </li>
          <li>
            These rules do not take away any right to a refund that your country&apos;s law gives
            you.
          </li>
        </LegalSection>
        <LegalSection title="How to ask">
          <li>
            {SUPPORT_EMAIL ? (
              <>
                Write to{" "}
                <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4">
                  {SUPPORT_EMAIL}
                </a>{" "}
                from the email address of your account.
              </>
            ) : (
              "Reply to the receipt you were sent by email."
            )}
          </li>
          <li>
            Dodo Payments, which sells the plans for us, returns the money to the card you paid
            with. Your bank may take some days to show it.
          </li>
          <li>A refunded plan ends straight away, and your account moves to Free.</li>
        </LegalSection>
      </div>
      <LegalLinks />
    </main>
  );
}
