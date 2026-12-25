import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, TEXT_LINK, type LegalSection } from "@/components/info-page";
import { GROUPS_OPEN } from "@/lib/groups";
import { PLANS, QUICK_FIXES_PER_DAY, STUDY_TOOLS_PER_DAY } from "@/lib/plans";

export const metadata: Metadata = { title: "Terms" };

const SECTIONS: LegalSection[] = [
  {
    title: "The service",
    points: [
      {
        label: "What Sage does",
        text: "Sage answers study questions. The answers are written by an AI.",
      },
      {
        label: "Check important answers",
        text: "Answers can be wrong. Check anything important, and do not use them as medical, legal or financial advice.",
      },
      { label: "Changes", text: "We may change or stop parts of the service." },
    ],
  },
  {
    title: "Your account",
    points: [
      {
        label: "One person, one account",
        text: "Keep your password to yourself. One account is for one person.",
      },
      {
        label: "Leaving Sage",
        text: "You can delete your account at any time in Settings.",
      },
    ],
  },
  {
    title: "Using it fairly",
    points: [
      {
        label: "What is not allowed",
        text: "Do not ask for harmful or illegal content, try to break or overload the site, get round the daily limits, or resell the answers as a service.",
      },
      {
        label: "School rules",
        text: "Follow your school's rules about using AI for homework and exams.",
      },
      { label: "Your files", text: "Attach only files you have the right to use." },
      ...(GROUPS_OPEN
        ? [
            {
              label: "Study groups",
              text: "Be kind. Share only study material, and never phone numbers, addresses, links or private details, yours or anyone else's. Let in only people you know. Our safety team reads reports, and may remove what was shared or take a person out of a group.",
            },
          ]
        : []),
      {
        label: "Classes",
        text: "Start a class only if you teach the learners in it. Give the code only to them, use their results only for teaching, and check a quiz before you give it. Our safety team decides who may teach, and can close classes.",
      },
      { label: "Breaking the rules", text: "We may close accounts that break these rules." },
    ],
  },
  {
    title: "Paid plans",
    points: [
      {
        label: "Prices and limits",
        text: `Plus is $${PLANS.plus.priceUsd} a month for ${PLANS.plus.questionsPerDay} questions a day. Pro is $${PLANS.pro.priceUsd} a month for unlimited questions, with a fair-use limit of ${PLANS.pro.questionsPerDay} a day. A new quiz or a new set of flashcards counts as one question; taking a quiz again and reviewing cards are free. Every plan has ${QUICK_FIXES_PER_DAY} quick fixes a day, and another ${STUDY_TOOLS_PER_DAY} for marking quiz answers and explaining mistakes. Prices are in US dollars and include tax.`,
      },
      {
        label: "Who takes the payment",
        text: "Dodo Payments sells the plans as our reseller, so its own terms also apply to the payment and its name may appear on your card statement.",
      },
      {
        label: "Renewing and cancelling",
        text: "Plans renew every month until you cancel. You can cancel on the Plans page, and keep the plan until the end of the month you paid for.",
      },
      {
        label: "Under 18",
        text: "If you are under 18, ask a parent or guardian before you pay.",
      },
      {
        label: "Refunds",
        text: (
          <>
            See also our{" "}
            <Link href="/refunds" className={TEXT_LINK}>
              refund policy
            </Link>
            .
          </>
        ),
      },
    ],
  },
];

// Draft: the team must review this before launch.
export default function TermsPage() {
  return (
    <LegalPage
      path="/terms"
      title="Terms of use"
      description="By using Sage, you agree to these terms."
      summary={[
        "Answers are written by an AI and can be wrong, so check anything important.",
        "Use Sage fairly, and follow your school's rules about AI.",
        "Paid plans renew every month until you cancel.",
      ]}
      sections={SECTIONS}
    />
  );
}
