import { ArrowUpRightIcon } from "lucide-react";
import { Newsreader } from "next/font/google";
import { cn } from "@/lib/utils";

const newsreader = Newsreader({ subsets: ["latin"], style: "italic", weight: "400" });

export const PILL =
  "flex h-12 items-center gap-4 rounded-full py-1.5 pr-1.5 pl-5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
export const DARK_PILL = cn(PILL, "bg-primary text-primary-foreground hover:bg-primary/90");

/** The round arrow at the end of a button. */
export function Arrow({ light = false, small = false }: { light?: boolean; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full",
        small ? "size-6" : "size-9",
        light ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground",
      )}
    >
      <ArrowUpRightIcon className={small ? "size-3.5" : "size-4"} />
    </span>
  );
}

/** The slanted words in a heading. */
export function Em({ children }: { children: React.ReactNode }) {
  return <em className={cn(newsreader.className, "tracking-[-0.03em]")}>{children}</em>;
}
