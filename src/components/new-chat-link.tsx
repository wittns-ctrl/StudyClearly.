"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/** Opens the home page or, when already there, puts the cursor in the question box. */
export function NewChatLink(props: Omit<ComponentProps<typeof Link>, "href" | "onClick">) {
  const isHome = usePathname() === "/";
  return (
    <Link
      {...props}
      href="/"
      onClick={(event) => {
        const box = isHome && document.querySelector<HTMLElement>("#question textarea");
        // Ctrl or Cmd still opens a new tab.
        if (!box || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        box.focus();
      }}
    />
  );
}
