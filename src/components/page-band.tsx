import Image from "next/image";
import { cn } from "@/lib/utils";

/** The top of a page: misty mountains that fade into it, or nothing behind it when `compact`. */
export function PageBand({
  children,
  width = "max-w-3xl",
  compact = false,
  className,
}: {
  children: React.ReactNode;
  width?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative isolate px-4",
        compact ? "pt-4 lg:pt-8" : "pt-6 pb-20 sm:pt-12 sm:pb-24",
        className,
      )}
    >
      {!compact && (
        <Image
          src="/scenery/misty-mountains.webp"
          alt=""
          fill
          sizes="(min-width: 640px) 100vw, 200vw"
          loading="eager"
          className="-z-10 filter-(--scenery-filter) mask-t-from-60% mask-b-from-55% object-cover object-[70%_42%]"
        />
      )}
      <div className={cn("mx-auto w-full", width)}>{children}</div>
    </div>
  );
}

/** A page whose first card overlaps the band. The first child must have its own background. */
export function BandPage({
  title,
  description,
  aside,
  width,
  children,
}: {
  title: string;
  description?: string;
  aside?: React.ReactNode;
  width?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <PageBand width={width}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-4xl font-medium tracking-tight">{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {aside}
        </div>
      </PageBand>
      <div
        className={cn(
          "relative mx-auto -mt-12 flex w-[calc(100%-2rem)] flex-col gap-5 pb-10 sm:-mt-14",
          width ?? "max-w-3xl",
        )}
      >
        {children}
      </div>
    </main>
  );
}

export function LoadingCard() {
  return (
    <p className="animate-pulse rounded-3xl bg-card p-5 text-muted-foreground shadow-soft">
      Loading…
    </p>
  );
}
