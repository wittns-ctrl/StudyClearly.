import {
  HouseIcon,
  LogOutIcon,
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
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

/** The menu on wide screens. Phones and tablets get SiteHeader instead. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-5 overflow-y-auto border-r border-border/60 bg-card/35 p-4 lg:flex">
      <Link href="/" className="flex h-11 items-center gap-2.5 px-1 text-lg font-semibold">
        <LogoMark />
        Sage AI
      </Link>
      <Link
        href="/"
        className={cn(buttonVariants({ variant: "outline", size: "lg" }), "justify-start text-sm")}
      >
        <PlusIcon aria-hidden />
        New chat
      </Link>
      <Suspense fallback={<div className="flex-1" />}>
        <Menu />
      </Suspense>
    </aside>
  );
}

async function Menu() {
  const user = await getUser();
  return (
    <>
      <nav aria-label="Main menu" className="flex flex-1 flex-col gap-1">
        <NavLink href="/">
          <HouseIcon aria-hidden />
          Home
        </NavLink>
        {user && (
          <NavLink href="/chats">
            <MessagesSquareIcon aria-hidden />
            My chats
          </NavLink>
        )}
        <NavLink href="/plans">
          <SparklesIcon aria-hidden />
          Plans
        </NavLink>
        {user && (
          <NavLink href="/settings">
            <SettingsIcon aria-hidden />
            Settings
          </NavLink>
        )}
      </nav>
      {user ? (
        <Suspense fallback={null}>
          <AccountCard userId={user.id} email={user.email} />
        </Suspense>
      ) : (
        <GuestCard />
      )}
    </>
  );
}

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-4 shadow-soft";

function GuestCard() {
  return (
    <div className={CARD}>
      <p className="text-sm text-muted-foreground">
        Sign up free to save your chats and ask {PLANS.free.questionsPerDay} questions a day.
      </p>
      <Link href="/signup" className={buttonVariants({ size: "lg" })}>
        Sign up
      </Link>
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "lg" })}>
        Log in
      </Link>
    </div>
  );
}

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
              className="h-full rounded-full bg-linear-to-r from-[#8d6be8] to-brand"
              style={{ width: `${Math.min(100, (used / questionsPerDay) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {plan !== "pro" && (
        <Link href="/plans" className={cn(buttonVariants({ size: "lg" }), "text-sm")}>
          <SparklesIcon aria-hidden />
          {plan === "free" ? "Upgrade" : "Upgrade to Pro"}
        </Link>
      )}
    </div>
  );
}
