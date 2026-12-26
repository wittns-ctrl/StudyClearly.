"use client";

import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { isAuthPage } from "@/lib/auth-pages";
import { SIDEBAR_COOKIE, SIDEBAR_SHRUNK } from "@/lib/sidebar-cookie";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * The sidebar's box, which shrinks to a strip of icons. What is inside changes with
 * group-data-shrunk/sidebar: classes, so it can stay on the server. The choice is kept in a
 * cookie, so the server draws the right width at once.
 */
export function SidebarFrame({
  startsShrunk,
  logo,
  children,
}: {
  startsShrunk: boolean;
  logo: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = useId();
  const [shrunk, setShrunk] = useState(startsShrunk);
  const Icon = shrunk ? PanelLeftOpenIcon : PanelLeftCloseIcon;
  const label = shrunk ? "Expand sidebar" : "Shrink sidebar";
  // Hidden here, not in the layout, so that it keeps its width when the learner comes back.
  const isHidden = isAuthPage(usePathname());

  function toggle() {
    const next = !shrunk;
    setShrunk(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? SIDEBAR_SHRUNK : ""}; path=/; max-age=${next ? ONE_YEAR_SECONDS : 0}; samesite=lax`;
  }

  if (isHidden) return null;
  return (
    <aside
      id={id}
      data-shrunk={shrunk || undefined}
      className="group/sidebar sticky top-0 z-30 hidden h-dvh w-64 shrink-0 flex-col gap-4 border-r bg-card p-4 data-shrunk:w-20 motion-safe:transition-[width] motion-safe:duration-200 not-data-shrunk:overflow-y-auto lg:flex"
    >
      <div className="flex items-center justify-between gap-2 group-data-shrunk/sidebar:flex-col">
        {logo}
        <Button
          variant="ghost"
          size="icon-lg"
          className="size-11 text-muted-foreground aria-expanded:text-muted-foreground aria-expanded:not-hover:bg-transparent"
          aria-expanded={!shrunk}
          aria-controls={id}
          aria-label={label}
          title={label}
          onClick={toggle}
        >
          <Icon aria-hidden className="size-4.5" />
        </Button>
      </div>
      {children}
    </aside>
  );
}
