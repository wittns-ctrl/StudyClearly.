import {
  ArrowRightIcon,
  CreditCardIcon,
  KeyRoundIcon,
  MailIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UndoIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";
import { buttonVariants } from "@/components/ui/button";
import { SUPPORT_EMAIL } from "@/lib/support";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contact" };

const TOPICS = [
  {
    href: "/forgot-password",
    icon: KeyRoundIcon,
    title: "I can't log in",
    text: "Get a link by email to choose a new password.",
  },
  {
    href: "/plans",
    icon: CreditCardIcon,
    title: "Change or cancel a plan",
    text: "See your plan, change it, or stop it from renewing.",
  },
  {
    href: "/refunds",
    icon: UndoIcon,
    title: "Ask for a refund",
    text: "Check when we refund a payment and how to ask.",
  },
  {
    href: "/settings",
    icon: Trash2Icon,
    title: "Delete my account",
    text: "Remove your account and all your chats in Settings.",
  },
  {
    href: "/privacy",
    icon: ShieldCheckIcon,
    title: "How my data is used",
    text: "Read what we store and who else handles it.",
  },
] as const;

export default function ContactPage() {
  return (
    <InfoPage
      path="/contact"
      title="Contact us"
      description="Find a quick answer, or write to the team."
    >
      <div className="grid items-start gap-5 md:grid-cols-[3fr_2fr]">
        <section className="rounded-3xl bg-card p-5 shadow-soft sm:p-8">
          <h2 className="text-xl font-medium tracking-tight sm:text-2xl">Quick answers</h2>
          <ul className="mt-3 divide-y">
            {TOPICS.map(({ href, icon: Icon, title, text }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex items-center gap-4 rounded-xl py-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium group-hover:underline">{title}</span>
                    <span className="block text-sm text-muted-foreground">{text}</span>
                  </span>
                  <ArrowRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground group-hover:text-brand-text"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-col gap-4 rounded-3xl bg-brand-soft p-5 sm:p-8">
          <h2 className="text-xl font-medium tracking-tight sm:text-2xl">Write to us</h2>
          {SUPPORT_EMAIL ? (
            <>
              <p className="leading-relaxed">
                Email <span className="font-medium [overflow-wrap:anywhere]">{SUPPORT_EMAIL}</span>{" "}
                and tell us:
              </p>
              <ul className="list-disc space-y-1.5 pl-5 leading-relaxed">
                <li>the email address of your account, if you have one</li>
                <li>what you were trying to do</li>
                <li>what happened instead</li>
              </ul>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className={cn(buttonVariants({ size: "lg" }), "h-12")}
              >
                <MailIcon aria-hidden />
                Send an email
              </a>
            </>
          ) : (
            <p className="leading-relaxed">
              Our support address is not open yet. For help with a payment, reply to the receipt you
              were sent by email.
            </p>
          )}
          <p className="text-sm leading-relaxed">
            Never send anyone your password or card number. We will not ask for them.
          </p>
        </section>
      </div>
    </InfoPage>
  );
}
