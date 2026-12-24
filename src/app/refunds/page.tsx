import type { Metadata } from "next";
import { LegalPage, TEXT_LINK, type LegalSection } from "@/components/info-page";
import { SUPPORT_EMAIL } from "@/lib/support";

export const metadata: Metadata = { title: "Refunds" };

const REFUND_DAYS = 7;

const SECTIONS: LegalSection[] = [
  {
    title: "When you can get a refund",
    points: [
      {
        label: "Your first payment",
        text: `If you are not happy with a paid plan, ask within ${REFUND_DAYS} days of your first payment and we will refund it in full.`,
      },
      {
        label: "Charged by mistake",
        text: "If you were charged twice or by mistake, we refund that payment whenever you ask.",
      },
      {
        label: "Renewals",
        text: "Other renewals are not refunded, but you can cancel at any time and keep your plan until the end of the month you paid for.",
      },
      {
        label: "Your legal rights",
        text: "These rules do not take away any right to a refund that your country's law gives you.",
      },
    ],
  },
  {
    title: "How to ask",
    points: [
      {
        label: "Write to us",
        text: SUPPORT_EMAIL ? (
          <>
            Write to{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className={`${TEXT_LINK} break-words`}>
              {SUPPORT_EMAIL}
            </a>{" "}
            from the email address of your account.
          </>
        ) : (
          "Reply to the receipt you were sent by email."
        ),
      },
      {
        label: "Getting your money",
        text: "Dodo Payments, which sells the plans for us, returns the money to the card you paid with. Your bank may take some days to show it.",
      },
      {
        label: "Your plan afterwards",
        text: "A refunded plan ends straight away, and your account moves to Free.",
      },
    ],
  },
];

// Draft: the team must review this before launch.
export default function RefundsPage() {
  return (
    <LegalPage
      path="/refunds"
      title="Refunds"
      description="When we give your money back, and how to ask."
      summary={[
        `Get a full refund if you ask within ${REFUND_DAYS} days of your first payment.`,
        "Charged twice or by mistake? We refund that whenever you ask.",
        "You can cancel at any time, and keep your plan until the end of the month you paid for.",
      ]}
      sections={SECTIONS}
    />
  );
}
