import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { LoadingCard, PageBand } from "@/components/page-band";

/** The top of a page inside a class, with the way back. */
export function ClassPage({
  back,
  title,
  about,
  children,
}: {
  back: { href: string; label: string };
  title: string;
  about?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageBand compact>
        <div className="flex flex-col gap-2.5">
          <Link
            href={back.href}
            className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeftIcon aria-hidden className="size-4 shrink-0" />
            <span className="wrap-anywhere">{back.label}</span>
          </Link>
          <h1 className="text-2xl font-semibold wrap-anywhere sm:text-3xl">{title}</h1>
          {about && <p className="text-sm wrap-anywhere text-muted-foreground">{about}</p>}
        </div>
      </PageBand>
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 pt-4">
        {children}
      </div>
    </>
  );
}

export function LoadingClass() {
  return (
    <PageBand compact>
      <LoadingCard />
    </PageBand>
  );
}
