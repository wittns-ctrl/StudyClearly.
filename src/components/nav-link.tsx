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
      className="flex h-11 items-center gap-3 rounded-2xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-soft [&_svg]:size-4.5"
    >
      {children}
    </Link>
  );
}

/** Shows its children only on the home and chat pages. */
export function OnChatPages({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return path === "/" || path.startsWith("/chat/") ? children : null;
}
