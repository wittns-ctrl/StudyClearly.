import {
  ChevronRightIcon,
  CreditCardIcon,
  KeyRoundIcon,
  LifeBuoyIcon,
  PaletteIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { DeleteAccount } from "@/components/delete-account";
import { LocalDate } from "@/components/local-date";
import { LogOutButton } from "@/components/log-out-button";
import { BandPage, LoadingCard } from "@/components/page-band";
import { ThemePicker } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";
import { getProfile, requireUser, type User } from "@/lib/account";
import { questionsToday } from "@/lib/answers";
import { loadFamily } from "@/lib/families";
import { namePeople } from "@/lib/family";
import { PLANS, type PlanId } from "@/lib/plans";
import { countOpenReports, countWaitingTeachers, isOnSafetyTeam } from "@/lib/safety";
import { getPlan } from "@/lib/subscriptions";
import { PreferencesForm } from "./preferences-form";
import { SettingsCard, SettingsRow } from "./settings-card";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  { id: "settings-answers", label: "Answers", icon: SlidersHorizontalIcon },
  { id: "settings-appearance", label: "Appearance", icon: PaletteIcon },
  { id: "settings-plan", label: "Plan", icon: CreditCardIcon },
  { id: "settings-sign-in", label: "Sign-in", icon: KeyRoundIcon },
  { id: "settings-family", label: "Family", icon: UsersIcon },
  { id: "settings-help", label: "Help", icon: LifeBuoyIcon },
  { id: "settings-delete", label: "Delete account", icon: Trash2Icon },
] as const;

const HELP = [
  { href: "/contact", label: "Contact us" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/refunds", label: "Refunds" },
] as const;

const OUTLINE = buttonVariants({ variant: "outline", size: "lg" });

export default function SettingsPage() {
  return (
    <BandPage
      width="max-w-4xl"
      title="Settings"
      description="Your account, and how Sage works for you."
    >
      <Suspense fallback={<LoadingCard />}>
        <Settings />
      </Suspense>
    </BandPage>
  );
}

async function Settings() {
  const user = await requireUser();
  const [profile, current] = await Promise.all([getProfile(user.id), getPlan(user.id)]);
  if (!profile) redirect("/login");
  const plan = PLANS[current.plan];

  return (
    <>
      <section
        aria-label="Your account"
        className="flex flex-wrap items-center gap-4 rounded-3xl bg-card p-5 shadow-soft sm:px-7"
      >
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-2xl font-medium text-primary-foreground uppercase"
        >
          {user.email.charAt(0)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <p className="w-full truncate font-medium">{user.email}</p>
          <p className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-text">
            {plan.label} plan
          </p>
        </div>
        <LogOutButton />
      </section>

      {/* Sized by its own width, because the sidebar takes some of the screen. */}
      <div className="@container">
        <div className="grid gap-5 @2xl:grid-cols-[11rem_minmax(0,1fr)]">
          <nav aria-label="Settings" className="hidden @2xl:block">
            <ul className="sticky top-24 flex flex-col gap-0.5">
              {SECTIONS.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground outline-none hover:bg-card hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60"
                  >
                    <Icon aria-hidden className="size-4.5 shrink-0" />
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex min-w-0 flex-col gap-5">
            <Suspense fallback={null}>
              <SafetyLink user={user} />
            </Suspense>

            <SettingsCard
              id="settings-answers"
              icon={SlidersHorizontalIcon}
              title="Your answers"
              description="Sage uses these for each new chat. You can adjust one chat without changing them."
            >
              <PreferencesForm
                educationLevel={profile.educationLevel}
                learningStyles={profile.learningStyles}
              />
            </SettingsCard>

            <SettingsCard
              id="settings-appearance"
              icon={PaletteIcon}
              title="Appearance"
              description="The colours change at once, and are remembered in this browser."
            >
              <ThemePicker />
            </SettingsCard>

            <SettingsCard
              id="settings-plan"
              icon={CreditCardIcon}
              title="Plan"
              description="What you have, and what you used today."
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p>
                    <span className="text-lg font-medium">{plan.label}</span>
                    {plan.priceUsd > 0 && (
                      <span className="text-sm text-muted-foreground">
                        {" "}
                        ${plan.priceUsd} a month
                      </span>
                    )}
                  </p>
                  {current.paidUntil && (
                    <p className="text-sm text-muted-foreground">
                      {current.autoRenew ? "Renews on " : "Ends on "}
                      <LocalDate iso={current.paidUntil} />
                    </p>
                  )}
                </div>
                <Link href="/plans" className={OUTLINE}>
                  {current.plan === "free" ? "See plans" : "Manage plan"}
                </Link>
              </div>
              <Suspense fallback={<div className="mt-5 h-14" />}>
                <Usage userId={user.id} plan={current.plan} />
              </Suspense>
            </SettingsCard>

            <SettingsCard
              id="settings-sign-in"
              icon={KeyRoundIcon}
              title="Sign-in"
              description="How you get into your account."
            >
              <div className="divide-y">
                <SettingsRow label="Email">{user.email}</SettingsRow>
                <SettingsRow
                  label="Password"
                  action={
                    <Link href="/forgot-password" className={OUTLINE}>
                      Change
                    </Link>
                  }
                >
                  We email you a link to choose a new one.
                </SettingsRow>
              </div>
            </SettingsCard>

            <SettingsCard
              id="settings-family"
              icon={UsersIcon}
              title="Family"
              description={
                <Suspense fallback="Show a parent how you are doing.">
                  <FamilyNews userId={user.id} />
                </Suspense>
              }
              action={
                <Link href="/family" className={OUTLINE}>
                  Open Family
                </Link>
              }
            />

            <SettingsCard
              id="settings-help"
              icon={LifeBuoyIcon}
              title="Help"
              description="Ask us something, or read the rules."
            >
              <ul className="divide-y">
                {HELP.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="-mx-2 flex min-h-12 items-center justify-between rounded-lg px-2 text-sm font-medium outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                    >
                      {label}
                      <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </SettingsCard>

            <SettingsCard
              id="settings-delete"
              icon={Trash2Icon}
              title="Delete account"
              isDanger
              description={
                <>
                  This removes your account and everything saved in it. It cannot be undone.
                  {current.plan !== "free" &&
                    current.autoRenew &&
                    " Your plan's renewal is cancelled, and the time already paid for is lost."}
                </>
              }
            >
              <DeleteAccount />
            </SettingsCard>
          </div>
        </div>
      </div>
    </>
  );
}

/** Today's questions. Pro is sold as unlimited, so it shows no number. */
async function Usage({ userId, plan }: { userId: string; plan: PlanId }) {
  const { questionsPerDay, unlimited } = PLANS[plan];
  if (unlimited) return <p className="mt-5 border-t pt-4 text-sm">Unlimited questions</p>;
  const used = await questionsToday(userId);
  if (used === null) return null;
  const share = Math.min(1, used / questionsPerDay);
  return (
    <div className="mt-5 border-t pt-4 text-sm">
      <p className="flex justify-between gap-3">
        <span className="font-medium">Questions today</span>
        <span className="text-muted-foreground tabular-nums">
          {Math.min(used, questionsPerDay)} of {questionsPerDay} used
        </span>
      </p>
      <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} />
      </div>
      <p className="mt-2 text-muted-foreground">You get new ones at midnight UTC.</p>
    </div>
  );
}

async function FamilyNews({ userId }: { userId: string }) {
  const { parents, children } = await loadFamily(userId);
  const asking = parents.filter(({ isAccepted }) => !isAccepted);
  if (asking.length > 0) {
    return `${namePeople(asking.map((p) => p.relation))} would like to see your progress.`;
  }
  if (parents.length > 0) {
    return `${namePeople(parents.map((p) => p.relation))} can see your study days, topics and badges.`;
  }
  return children.length > 0
    ? "See how your children are doing."
    : "Show a parent how you are doing, or follow your child.";
}

/** Only for the people who read reports. */
async function SafetyLink({ user }: { user: User }) {
  if (!(await isOnSafetyTeam(user))) return null;
  const [open, teachers] = await Promise.all([countOpenReports(), countWaitingTeachers()]);
  return (
    <SettingsCard
      icon={ShieldCheckIcon}
      title="Safety team"
      description={
        <>
          {open === 0 ? "No open reports." : `${open} open ${open === 1 ? "report" : "reports"}.`}
          {teachers > 0 &&
            ` ${teachers} ${teachers === 1 ? "teacher waits" : "teachers wait"} for you.`}
        </>
      }
      action={
        <Link href="/safety" className={OUTLINE}>
          Open Safety
        </Link>
      }
    />
  );
}
