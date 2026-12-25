import {
  CalendarCheckIcon,
  ChartNoAxesColumnIcon,
  HouseIcon,
  LayersIcon,
  MessagesSquareIcon,
  NotebookPenIcon,
  PenLineIcon,
  PlusIcon,
  SchoolIcon,
  SettingsIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { LogOutButton } from "@/components/log-out-button";
import { LogoMark } from "@/components/logo";
import { NavLink, SidebarLabel } from "@/components/nav-link";
import { NewChatLink } from "@/components/new-chat-link";
import { RecentChats } from "@/components/recent-chats";
import { SidebarFrame } from "@/components/sidebar-frame";
import { ThemeButton } from "@/components/theme-button";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";
import { questionsToday } from "@/lib/answers";
import { GROUPS_OPEN } from "@/lib/groups";
import { PLANS } from "@/lib/plans";
import { SIDEBAR_COOKIE, SIDEBAR_SHRUNK } from "@/lib/sidebar-cookie";
import { getPlan } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

/** The menu for signed-in learners on wide screens. Guests and small screens get SiteHeader. */
export async function Sidebar() {
  const user = await getUser();
  if (!user) return null;
  const startsShrunk = (await cookies()).get(SIDEBAR_COOKIE)?.value === SIDEBAR_SHRUNK;
  return (
    <SidebarFrame
      startsShrunk={startsShrunk}
      logo={
        <Link href="/" className="flex h-11 items-center gap-2.5 px-1 text-lg font-semibold">
          <LogoMark />
          <span className="group-data-shrunk/sidebar:sr-only">Sage</span>
        </Link>
      }
    >
      <NewChatLink
        className={cn(
          buttonVariants({ size: "lg" }),
          "group/item relative text-sm group-data-shrunk/sidebar:px-0",
        )}
      >
        <PlusIcon aria-hidden />
        <SidebarLabel>New chat</SidebarLabel>
      </NewChatLink>
      <nav aria-label="Main menu" className="flex flex-col gap-0.5">
        <NavLink href="/">
          <HouseIcon aria-hidden />
          <SidebarLabel>Home</SidebarLabel>
        </NavLink>
        <NavLink href="/chats">
          <MessagesSquareIcon aria-hidden />
          <SidebarLabel>My chats</SidebarLabel>
        </NavLink>
        <NavLink href="/notes">
          <NotebookPenIcon aria-hidden />
          <SidebarLabel>Notes</SidebarLabel>
        </NavLink>
        <NavLink href="/essays">
          <PenLineIcon aria-hidden />
          <SidebarLabel>Essays</SidebarLabel>
        </NavLink>
        <NavLink href="/flashcards">
          <LayersIcon aria-hidden />
          <SidebarLabel>Flashcards</SidebarLabel>
        </NavLink>
        {GROUPS_OPEN && (
          <NavLink href="/groups">
            <UsersIcon aria-hidden />
            <SidebarLabel>Groups</SidebarLabel>
          </NavLink>
        )}
        <NavLink href="/classes">
          <SchoolIcon aria-hidden />
          <SidebarLabel>Classes</SidebarLabel>
        </NavLink>
        <NavLink href="/exams">
          <CalendarCheckIcon aria-hidden />
          <SidebarLabel>Exams</SidebarLabel>
        </NavLink>
        <NavLink href="/progress">
          <ChartNoAxesColumnIcon aria-hidden />
          <SidebarLabel>Progress</SidebarLabel>
        </NavLink>
        <NavLink href="/plans">
          <SparklesIcon aria-hidden />
          <SidebarLabel>Plans</SidebarLabel>
        </NavLink>
        <NavLink href="/settings">
          <SettingsIcon aria-hidden />
          <SidebarLabel>Settings</SidebarLabel>
        </NavLink>
      </nav>
      {/* Icons alone would not tell the chats apart, so the shrunk sidebar leaves them out. So do
          short screens, which have no room for them. */}
      <div className="flex min-h-0 flex-1 flex-col group-data-shrunk/sidebar:invisible [@media(max-height:940px)]:invisible">
        <Suspense fallback={null}>
          <RecentChats />
        </Suspense>
      </div>
      <ThemeButton place="sidebar" />
      <Suspense fallback={null}>
        <AccountCard userId={user.id} email={user.email} />
      </Suspense>
    </SidebarFrame>
  );
}

const CARD =
  "flex flex-col gap-3 rounded-3xl border bg-card p-4 group-data-shrunk/sidebar:border-0 group-data-shrunk/sidebar:p-0";

async function AccountCard({ userId, email }: { userId: string; email: string }) {
  const [{ plan }, used] = await Promise.all([getPlan(userId), questionsToday(userId)]);
  const { label, questionsPerDay, unlimited } = PLANS[plan];
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2.5 group-data-shrunk/sidebar:flex-col">
        <span
          aria-hidden
          title={email}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-text uppercase"
        >
          {email.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1 text-sm group-data-shrunk/sidebar:hidden">
          <p className="truncate font-medium" title={email}>
            {email}
          </p>
          <p className="text-xs text-muted-foreground">{label} plan</p>
        </div>
        <LogOutButton iconOnly />
      </div>
      {used !== null && !unlimited && (
        <div className="flex flex-col gap-1.5 text-xs group-data-shrunk/sidebar:hidden">
          <p className="flex justify-between">
            <span className="text-muted-foreground">Questions today</span>
            <span className="font-medium">
              {used} / {questionsPerDay}
            </span>
          </p>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-linear-to-r from-[color-mix(in_oklch,var(--brand),white_60%)] to-brand"
              style={{ width: `${Math.min(100, (used / questionsPerDay) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {plan !== "pro" && (
        <Link
          href="/plans"
          className={cn(
            buttonVariants({ variant: "secondary", size: "lg" }),
            "text-sm group-data-shrunk/sidebar:hidden",
          )}
        >
          <SparklesIcon aria-hidden />
          {plan === "free" ? "Upgrade" : "Upgrade to Pro"}
        </Link>
      )}
    </div>
  );
}
