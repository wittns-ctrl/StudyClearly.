"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isAuthPage } from "@/lib/auth-pages";

/** A row in the sidebar: a page or a button. */
export const SIDEBAR_ITEM =
  "group/item relative flex h-11 lg:[@media(min-height:841px)_and_(max-height:940px)]:h-10 lg:[@media(max-height:840px)]:h-9 items-center gap-3 rounded-xl px-3 group-data-shrunk/sidebar:justify-center group-data-shrunk/sidebar:px-0 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand-text [&_svg]:size-4.5 [&_svg]:shrink-0";

/** The words beside a sidebar icon. In the shrunk sidebar they pop out beside it when pointed at. */
export function SidebarLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="truncate group-data-shrunk/sidebar:pointer-events-none group-data-shrunk/sidebar:absolute group-data-shrunk/sidebar:left-full group-data-shrunk/sidebar:ml-3 group-data-shrunk/sidebar:rounded-lg group-data-shrunk/sidebar:bg-foreground group-data-shrunk/sidebar:px-2.5 group-data-shrunk/sidebar:py-1.5 group-data-shrunk/sidebar:text-xs group-data-shrunk/sidebar:text-background group-data-shrunk/sidebar:opacity-0 group-data-shrunk/sidebar:group-hover/item:opacity-100 group-data-shrunk/sidebar:group-focus-visible/item:opacity-100">
      {children}
    </span>
  );
}

/** A sidebar link, marked when its page is open. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const isCurrent = usePathname() === href;
  return (
    <Link href={href} aria-current={isCurrent ? "page" : undefined} className={SIDEBAR_ITEM}>
      {children}
    </Link>
  );
}

/** Shows its children on every page but the log-in and password pages, which get `instead`. */
export function ExceptAuthPages({
  instead,
  children,
}: {
  instead: React.ReactNode;
  children: React.ReactNode;
}) {
  return isAuthPage(usePathname()) ? instead : children;
}

/** Shows its children on every page but the home page. */
export function ExceptHome({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? null : children;
}
