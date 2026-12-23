import { cn } from "@/lib/utils";

/** The navy band at the top of a page. It joins the navy bar of SiteHeader. */
export function PageBand({
  children,
  width = "max-w-3xl",
  className,
}: {
  children: React.ReactNode;
  width?: string;
  className?: string;
}) {
  return (
    <div className={cn("night relative isolate px-4 pt-6 pb-20 sm:pt-10 sm:pb-24", className)}>
      <div aria-hidden className="night-glow absolute inset-0 -z-10" />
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
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            {description && <p className="text-muted-foreground">{description}</p>}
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
