"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A sidebar link, marked when its page is open. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const isCurrent = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand-text [&_svg]:size-4.5"
    >
      {children}
    </Link>
  );
}

/** Shows its children on every page but the home page. */
export function ExceptHome({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? null : children;
}
