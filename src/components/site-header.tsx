import { PlusIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Arrow, PILL } from "@/components/accents";
import { FloatingBar } from "@/components/floating-bar";
import { LogoMark } from "@/components/logo";
import { ExceptHome } from "@/components/nav-link";
import { ThemeButton } from "@/components/theme-button";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";
import { cn } from "@/lib/utils";

// Narrow, so the links fit beside the name at 360 px.
const LINK = cn(buttonVariants({ variant: "ghost", size: "lg" }), "px-2.5 text-sm sm:px-4");

/** The top bar: for guests on every screen, and for learners where there is no Sidebar. */
export function SiteHeader() {
  return (
    <Suspense fallback={null}>
      <AccountHeader />
    </Suspense>
  );
}

async function AccountHeader() {
  const user = await getUser();
  if (!user) {
    // The visitor home page has its own top bar; see welcome.tsx.
    return (
      <ExceptHome>
        <GuestBar />
      </ExceptHome>
    );
  }
  return (
    <Bar className="lg:hidden" shortName>
      <nav aria-label="Main menu" className="flex">
        <Link href="/chats" className={LINK}>
          My chats
        </Link>
        <Link href="/flashcards" className={LINK}>
          <span className="sm:hidden">Cards</span>
          <span className="max-sm:hidden">Flashcards</span>
        </Link>
        {/* An icon on phones, where there is no room for the word. */}
        <Link href="/settings" className={cn(LINK, "max-sm:w-11 max-sm:px-0")}>
          <SettingsIcon aria-hidden className="size-5 sm:hidden" />
          <span className="max-sm:sr-only">Settings</span>
        </Link>
        <ThemeButton place="top-bar" />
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

/** The bar for visitors. `inChat` leaves out the link to the home page they are already on. */
export function GuestBar({ inChat = false }: { inChat?: boolean }) {
  return (
    <Bar>
      <nav aria-label="Main menu" className="contents">
        <div className="hidden items-center gap-7 text-sm md:flex">
          {!inChat && (
            <Link href="/#features" className="py-3 hover:underline">
              Features
            </Link>
          )}
          <Link href="/plans" className="py-3 hover:underline">
            Pricing
          </Link>
          <Link href="/login" className="py-3 hover:underline">
            Log in
          </Link>
        </div>
        <div className="flex items-center gap-1">
          <Link href="/login" className="px-3 py-3 text-sm font-medium md:hidden">
            Log in
          </Link>
          <Link href="/signup" className={cn(PILL, "bg-card/90 hover:bg-card")}>
            Sign up<span className="-ml-3 hidden sm:inline">free</span>
            <Arrow />
          </Link>
        </div>
      </nav>
    </Bar>
  );
}

function Bar({
  className,
  shortName = false,
  children,
}: {
  className?: string;
  /** Only the logo on phones, to leave room for the links. */
  shortName?: boolean;
  children: React.ReactNode;
}) {
  return (
    <FloatingBar className={className}>
      <Link href="/" className="flex h-11 items-center gap-2.5 text-xl font-bold tracking-tight">
        <LogoMark />
        <span className={shortName ? "max-sm:sr-only" : undefined}>Sage</span>
      </Link>
      {children}
    </FloatingBar>
  );
}
