import { cn } from "@/lib/utils";

/**
 * The Sage mark: a sage leaf. src/app/icon.svg is the same drawing. The gradient is CSS,
 * because an SVG gradient needs an id, and ids clash with pages that stay mounted but hidden.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-9 shrink-0 rounded-full bg-[linear-gradient(135deg,#9ccfa9,#2f7d5c_55%,#1c4534)]",
        className,
      )}
    >
      <svg viewBox="0 0 48 48" className="size-full">
        <path
          fill="#fff"
          d="M36 11C22 11 12.5 17.5 12.5 27.5c0 5 3.5 8.5 8.5 8.5C31 36 36 25 36 11Z"
        />
        <path
          fill="none"
          stroke="#2f7d5c"
          strokeWidth="2.4"
          strokeLinecap="round"
          d="M11.5 38C16 31 21.5 25 29 19.5"
        />
      </svg>
    </span>
  );
}
