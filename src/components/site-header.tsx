import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";
import { cn } from "@/lib/utils";

/** The top bar: for guests on every screen, and for learners where there is no Sidebar. */
export function SiteHeader() {
  return (
    <Suspense fallback={<Bar className="lg:hidden" />}>
      <AccountHeader />
    </Suspense>
  );
}

async function AccountHeader() {
  const user = await getUser();
  // Narrow, so the links fit beside the name at 360 px.
  const link = cn(buttonVariants({ variant: "ghost", size: "lg" }), "px-2.5 text-sm sm:px-4");
  if (!user) {
    return (
      <Bar>
        <nav aria-label="Main menu" className="flex flex-1 items-center justify-end gap-1">
          <div className="mx-auto hidden md:flex">
            <Link href="/#how-it-works" className={link}>
              How it works
            </Link>
            <Link href="/#features" className={link}>
              Features
            </Link>
            <Link href="/plans" className={link}>
              Plans
            </Link>
          </div>
          <Link href="/login" className={link}>
            Log in
          </Link>
          <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "text-sm")}>
            <span>
              Sign up<span className="hidden sm:inline"> free</span>
            </span>
          </Link>
        </nav>
      </Bar>
    );
  }
  return (
    <Bar className="lg:hidden">
      <nav aria-label="Main menu" className="flex">
        <Link href="/chats" className={link}>
          My chats
        </Link>
        <Link href="/settings" className={link}>
          Settings
        </Link>
        <Link
          href="/"
          aria-label="New chat"
          className={cn(buttonVariants({ size: "lg" }), "w-11 px-0")}
        >
          <PlusIcon aria-hidden />
        </Link>
      </nav>
    </Bar>
  );
}

function Bar({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <header className={cn("night px-4 pt-3", className)}>
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between rounded-full border bg-card/60 pr-1.5 pl-2">
        <Link href="/" className="flex h-11 items-center gap-2 font-semibold whitespace-nowrap">
          <LogoMark className="size-8" />
          Sage AI
        </Link>
        {children}
      </div>
    </header>
  );
}
