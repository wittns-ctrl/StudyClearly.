import Link from "next/link";
import { Suspense } from "react";
import { logOut } from "@/app/auth/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/account";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-2xl items-center justify-between px-4">
        <Link href="/" className="flex h-11 items-center font-semibold">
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

  if (!user) {
    return (
      <nav className="flex gap-1">
        <Link href="/login" className={buttonVariants({ variant: "ghost", size: "lg" })}>
          Log in
        </Link>
        <Link href="/signup" className={buttonVariants({ size: "lg" })}>
          Sign up
        </Link>
      </nav>
    );
  }

  return (
    <nav className="flex gap-1">
      <Link href="/settings" className={buttonVariants({ variant: "ghost", size: "lg" })}>
        Settings
      </Link>
      <form action={logOut}>
        <Button type="submit" variant="ghost" size="lg">
          Log out
        </Button>
      </form>
    </nav>
  );
}
