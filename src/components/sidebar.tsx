import {
  HouseIcon,
  LogOutIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  PlusIcon,
  SettingsIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { logOut } from "@/app/auth/actions";
import { LogoMark } from "@/components/logo";
import { NavLink } from "@/components/nav-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";
import { questionsToday } from "@/lib/answers";
import { listChats, type ChatSummary } from "@/lib/chats";
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

const RECENT_CHATS = 12;

/** The menu for signed-in learners on wide screens. Guests and small screens get SiteHeader. */
export async function Sidebar() {
  const user = await getUser();
  if (!user) return null;
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 border-r bg-card/60 p-4 lg:flex">
      <Link href="/" className="flex h-11 items-center gap-2.5 px-1 text-lg font-semibold">
        <LogoMark />
        Sage
      </Link>
      <Link href="/" className={cn(buttonVariants({ size: "lg" }), "text-sm")}>
        <PlusIcon aria-hidden />
        New chat
      </Link>
      <nav aria-label="Main menu" className="flex flex-col gap-0.5">
        <NavLink href="/">
          <HouseIcon aria-hidden />
          Home
        </NavLink>
        <NavLink href="/chats">
          <MessagesSquareIcon aria-hidden />
          My chats
        </NavLink>
        <NavLink href="/plans">
          <SparklesIcon aria-hidden />
          Plans
        </NavLink>
        <NavLink href="/settings">
          <SettingsIcon aria-hidden />
          Settings
        </NavLink>
      </nav>
      <div className="flex min-h-0 flex-1 flex-col">
        <Suspense fallback={null}>
          <RecentChats />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <AccountCard userId={user.id} email={user.email} />
      </Suspense>
    </aside>
  );
}

async function RecentChats() {
  let chats: ChatSummary[];
  try {
    chats = await listChats(RECENT_CHATS);
  } catch (error) {
    // An extra on the page, so it must never stop a chat from opening.
    console.error("Could not load recent chats:", error);
    return null;
  }
  if (chats.length === 0) return null;
  return (
    <nav aria-labelledby="recent-chats" className="flex min-h-0 flex-col gap-1 border-t pt-3">
      <h2 id="recent-chats" className="px-3 text-xs font-medium text-muted-foreground">
        Recent chats
      </h2>
      <ul className="flex flex-col gap-0.5 overflow-y-auto">
        {chats.map(({ id, title }) => (
          <li key={id}>
            <NavLink href={`/chat/${id}`}>
              <MessageCircleIcon aria-hidden className="shrink-0" />
              <span className="truncate" title={title}>
                {title}
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const CARD = "flex flex-col gap-3 rounded-3xl border bg-card p-4";

async function AccountCard({ userId, email }: { userId: string; email: string }) {
  const [{ plan }, used] = await Promise.all([getPlan(userId), questionsToday(userId)]);
  const { label, questionsPerDay, unlimited } = PLANS[plan];
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-text uppercase"
        >
          {email.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium" title={email}>
            {email}
          </p>
          <p className="text-xs text-muted-foreground">{label} plan</p>
        </div>
        <form action={logOut}>
          <Button type="submit" variant="ghost" size="icon-lg" aria-label="Log out" title="Log out">
            <LogOutIcon aria-hidden />
          </Button>
        </form>
      </div>
      {used !== null && !unlimited && (
        <div className="flex flex-col gap-1.5 text-xs">
          <p className="flex justify-between">
            <span className="text-muted-foreground">Questions today</span>
            <span className="font-medium">
              {used} / {questionsPerDay}
            </span>
          </p>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-linear-to-r from-[#d3e59a] to-brand"
              style={{ width: `${Math.min(100, (used / questionsPerDay) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {plan !== "pro" && (
        <Link
          href="/plans"
          className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "text-sm")}
        >
          <SparklesIcon aria-hidden />
          {plan === "free" ? "Upgrade" : "Upgrade to Pro"}
        </Link>
      )}
    </div>
  );
}
