"use client";

import { Popover } from "@base-ui/react/popover";
import { CheckIcon, PaletteIcon } from "lucide-react";
import { useId } from "react";
import { SIDEBAR_ITEM, SidebarLabel } from "@/components/nav-link";
import { saveTheme, useTheme } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { THEMES } from "@/lib/themes";
import { cn } from "@/lib/utils";

/** Opens a small list of colour themes: a row in the sidebar, or an icon in the top bar. */
export function ThemeButton({ place }: { place: "sidebar" | "top-bar" }) {
  const inSidebar = place === "sidebar";
  return (
    <Popover.Root>
      {inSidebar ? (
        <Popover.Trigger
          className={cn(
            SIDEBAR_ITEM,
            "w-full cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted data-popup-open:text-foreground",
          )}
        >
          <PaletteIcon aria-hidden />
          <SidebarLabel>Colour theme</SidebarLabel>
          {/* The colours in use now. */}
          <span aria-hidden className="ml-auto flex -space-x-1.5 group-data-shrunk/sidebar:hidden">
            <span className="size-4 rounded-full bg-background ring-1 ring-input" />
            <span className="size-4 rounded-full bg-brand ring-2 ring-card" />
          </span>
        </Popover.Trigger>
      ) : (
        <Popover.Trigger
          render={
            <Button variant="ghost" size="lg" className="w-11 px-0" aria-label="Colour theme" />
          }
        >
          <PaletteIcon aria-hidden className="size-5" />
        </Popover.Trigger>
      )}
      <Popover.Portal>
        <Popover.Positioner
          side={inSidebar ? "right" : "bottom"}
          align="end"
          sideOffset={inSidebar ? 24 : 14}
          collisionPadding={12}
          className="z-50"
        >
          <Popover.Popup className="w-60 origin-(--transform-origin) rounded-3xl bg-popover p-2 text-popover-foreground shadow-xl ring-1 shadow-foreground/10 ring-foreground/10 outline-none data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 motion-reduce:animate-none">
            <Popover.Title className="px-3 pt-2 pb-1.5 text-sm font-medium">
              Colour theme
            </Popover.Title>
            <ThemeList />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Stays open after a choice, so themes can be compared. */
function ThemeList() {
  const id = useId();
  const current = useTheme();
  return (
    <div role="radiogroup" aria-label="Colour theme" className="flex flex-col gap-0.5">
      {THEMES.map(({ id: theme, label }) => (
        <label
          key={theme}
          className="relative flex h-11 cursor-pointer items-center gap-3 rounded-2xl px-3 text-sm font-medium transition-colors hover:bg-muted has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={`${id}-theme`}
            value={theme}
            checked={current === theme}
            onChange={() => saveTheme(theme)}
            className="sr-only"
          />
          {/* Half page colour, half button colour. */}
          <span
            aria-hidden
            data-theme={theme}
            className="size-6 rounded-full bg-[linear-gradient(135deg,var(--background)_50%,var(--brand)_50%)] ring-1 ring-input"
          />
          {label}
          {current === theme && <CheckIcon aria-hidden className="ml-auto size-4" />}
        </label>
      ))}
    </div>
  );
}
