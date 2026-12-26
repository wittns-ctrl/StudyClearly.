"use client";

import {
  CalendarCheckIcon,
  ChartNoAxesColumnIcon,
  HouseIcon,
  LayersIcon,
  MenuIcon,
  NotebookPenIcon,
  PenLineIcon,
  SchoolIcon,
  SettingsIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SIDEBAR_ITEM } from "@/components/nav-link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/", label: "Home", icon: HouseIcon },
  { href: "/notes", label: "Notes", icon: NotebookPenIcon },
  { href: "/essays", label: "Essays", icon: PenLineIcon },
  { href: "/flashcards", label: "Flashcards", icon: LayersIcon },
  { href: "/groups", label: "Groups", icon: UsersIcon },
  { href: "/classes", label: "Classes", icon: SchoolIcon },
  { href: "/exams", label: "Exams", icon: CalendarCheckIcon },
  { href: "/progress", label: "Progress", icon: ChartNoAxesColumnIcon },
  { href: "/plans", label: "Plans", icon: SparklesIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/** The learner's pages, on screens too narrow for the Sidebar. */
export function MenuButton({ hasGroups }: { hasGroups: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <>
      <Button
        variant="ghost"
        size="lg"
        className="w-11 px-0"
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <MenuIcon aria-hidden className="size-5" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-22 translate-y-0">
          <DialogHeader>
            <DialogTitle>Menu</DialogTitle>
          </DialogHeader>
          <nav aria-label="Pages" className="flex flex-col gap-0.5">
            {PAGES.filter(({ href }) => hasGroups || href !== "/groups").map(
              ({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  // This bar stays on the next page, too.
                  onClick={() => setOpen(false)}
                  className={cn(
                    SIDEBAR_ITEM,
                    "text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  )}
                >
                  <Icon aria-hidden />
                  {label}
                </Link>
              ),
            )}
          </nav>
        </DialogContent>
      </Dialog>
    </>
  );
}
