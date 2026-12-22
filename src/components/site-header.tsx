import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";
import { cn } from "@/lib/utils";

/** The menu on phones and tablets. Wide screens get Sidebar instead. */
export function SiteHeader() {
  return (
    <header className="px-4 pt-3 lg:hidden">
      <div className="mx-auto flex h-14 w-full max-w-2xl items-center justify-between rounded-full bg-card/80 pr-1.5 pl-2 shadow-soft">
        <Link href="/" className="flex h-11 items-center gap-2 font-semibold whitespace-nowrap">
          <LogoMark className="size-8" />
          Sage AI
        </Link>
        <Suspense fallback={null}>
          <AccountLinks />
        </Suspense>
      </div>
    </header>
  );
}

async function AccountLinks() {
  const user = await getUser();
  // Narrow, so the links fit beside the name at 360 px.
  const link = cn(buttonVariants({ variant: "ghost", size: "lg" }), "px-2.5 text-sm sm:px-4");
  if (!user) {
    return (
      <nav aria-label="Main menu" className="flex gap-1">
        <Link href="/login" className={link}>
          Log in
        </Link>
        <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "text-sm")}>
          Sign up
        </Link>
      </nav>
    );
  }
  return (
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
  );
}
