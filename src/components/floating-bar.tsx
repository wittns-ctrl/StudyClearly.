"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

function subscribe(listener: () => void) {
  window.addEventListener("scroll", listener, { passive: true });
  return () => window.removeEventListener("scroll", listener);
}

/** A top bar that stays in view, and turns to frosted glass once the page is scrolled. */
export function FloatingBar({
  overlay = false,
  className,
  children,
}: {
  /** Lies over the top of the page instead of pushing it down. */
  overlay?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const scrolled = useSyncExternalStore(
    subscribe,
    () => window.scrollY > 24,
    () => false,
  );
  return (
    <header
      className={cn("sticky top-0 z-40 h-20 px-2 pt-2 sm:px-4", overlay && "-mb-20", className)}
    >
      <div
        className={cn(
          "mx-auto flex h-16 max-w-[66rem] items-center justify-between gap-2 rounded-full border px-2 transition-[background-color,border-color,box-shadow] duration-300 sm:px-4",
          scrolled
            ? "border-white/60 bg-card/60 shadow-lg shadow-[#24382f]/10 backdrop-blur-lg backdrop-saturate-150"
            : "border-transparent",
        )}
      >
        {children}
      </div>
    </header>
  );
}
