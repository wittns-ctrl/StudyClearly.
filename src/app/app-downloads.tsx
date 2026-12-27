"use client";

import {
  ChevronDownIcon,
  DownloadIcon,
  LaptopIcon,
  MonitorIcon,
  SmartphoneIcon,
  type LucideIcon,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import { PILL } from "@/components/accents";
import { appFor, type AppId, inApp, inOrder } from "@/lib/apps";
import { cn } from "@/lib/utils";

const ICONS: Record<AppId, LucideIcon> = {
  android: SmartphoneIcon,
  windows: MonitorIcon,
  ubuntu: LaptopIcon,
  fedora: LaptopIcon,
};

const never = () => () => {};

/** A download for each system, with the visitor's own first. */
export function AppDownloads() {
  const userAgent = useSyncExternalStore(
    never,
    () => navigator.userAgent,
    () => "",
  );
  if (inApp(userAgent)) {
    return (
      <p className="self-center rounded-3xl border bg-card px-5 py-4 text-center text-sm">
        You are using the app now. To get it on another device, open Sage in a browser there.
      </p>
    );
  }
  const own = appFor(userAgent);
  const apps = inOrder(own);
  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {apps.map(({ id, label, href, size }) => {
          const Icon = ICONS[id];
          const isOwn = id === own;
          return (
            <li key={id} className="flex flex-col gap-5 rounded-3xl border bg-card p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-text">
                  <Icon aria-hidden className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-medium">{label}</h3>
                  <p className="text-sm text-muted-foreground">
                    {isOwn ? `For this device, ${size}` : size}
                  </p>
                </div>
              </div>
              <a
                href={href}
                aria-label={`Download Sage for ${label}, ${size}`}
                className={cn(
                  PILL,
                  // The team's choice. The visitor home page is always Forest, so it can be fixed.
                  "mt-auto justify-between bg-[#28684c] pr-4 text-white hover:bg-[#1f553d]",
                )}
              >
                Download
                <DownloadIcon aria-hidden className="size-4" />
              </a>
            </li>
          );
        })}
      </ul>
      <details className="group rounded-3xl border bg-card px-5 text-sm">
        <summary className="-mx-3 flex min-h-12 cursor-pointer list-none items-center justify-between rounded-2xl px-3 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
          How to install it
          <ChevronDownIcon aria-hidden className="size-4 group-open:rotate-180" />
        </summary>
        <div className="grid gap-x-8 gap-y-5 pt-2 pb-5 sm:grid-cols-2">
          {apps.map(({ id, label, steps }) => (
            <div key={id}>
              <h4 className="pb-1 font-medium">{label}</h4>
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
                {steps.map((step) => (
                  <li key={step} className="[overflow-wrap:anywhere]">
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
