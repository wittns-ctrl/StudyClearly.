import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { BandPage } from "@/components/page-band";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refunds", label: "Refunds" },
  { href: "/contact", label: "Contact" },
] as const;

type InfoPath = (typeof PAGES)[number]["href"];

export const TEXT_LINK =
  "font-medium text-brand-text underline underline-offset-4 hover:decoration-2";

/** The frame of the Terms, Privacy, Refunds and Contact pages, with tabs between them. */
export function InfoPage({
  path,
  title,
  description,
  children,
}: {
  path: InfoPath;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <BandPage title={title} description={description} width="max-w-5xl">
      <nav
        aria-label="Help and legal"
        className="grid w-full max-w-md grid-cols-4 rounded-full bg-card p-1.5 shadow-soft"
      >
        {PAGES.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={href === path ? "page" : undefined}
            className="grid h-11 place-items-center rounded-full text-sm font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </BandPage>
  );
}

export type LegalSection = {
  title: string;
  points: { label: string; text: React.ReactNode }[];
};

/** A page of rules: the main points first, then numbered sections with a list of contents. */
export function LegalPage({
  summary,
  sections,
  ...page
}: {
  path: InfoPath;
  title: string;
  description: string;
  summary: string[];
  sections: LegalSection[];
}) {
  // Visited pages stay in the document but hidden, so ids must differ between pages.
  const contents = sections.map(({ title }) => ({
    title,
    id: `${page.path.slice(1)}-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`,
  }));
  return (
    <InfoPage {...page}>
      {/* Sized by its own width, because the sidebar takes some of the screen when signed in. */}
      <div className="@container">
        <div className="grid gap-5 @4xl:grid-cols-[13rem_minmax(0,1fr)] @4xl:gap-8">
          <aside>
            <details className="group rounded-3xl bg-card px-5 shadow-soft @4xl:hidden">
              <summary className="flex h-12 cursor-pointer list-none items-center justify-between rounded-3xl font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                On this page
                <ChevronDownIcon aria-hidden className="size-4 group-open:rotate-180" />
              </summary>
              <Contents contents={contents} className="pb-3" />
            </details>
            <div className="sticky top-24 hidden pt-2 @4xl:block">
              <p className="px-3 pb-2 text-sm font-medium">On this page</p>
              <Contents contents={contents} />
            </div>
          </aside>
          <div className="flex min-w-0 flex-col gap-5">
            <section className="rounded-3xl bg-brand-soft p-5 sm:p-8">
              <h2 className="text-lg font-medium tracking-tight">In short</h2>
              <ul className="mt-3 flex flex-col gap-2.5">
                {summary.map((point) => (
                  <li key={point} className="flex gap-3 leading-relaxed">
                    <CheckIcon aria-hidden className="mt-1 size-4.5 shrink-0 text-brand-text" />
                    {point}
                  </li>
                ))}
              </ul>
            </section>
            <div className="divide-y rounded-3xl bg-card px-5 shadow-soft sm:px-8">
              {sections.map(({ title, points }, index) => (
                <section key={title} id={contents[index].id} className="scroll-mt-24 py-7 sm:py-9">
                  <h2 className="flex gap-3 text-xl font-medium tracking-tight sm:text-2xl">
                    <span className="text-brand-text tabular-nums">{index + 1}.</span>
                    {title}
                  </h2>
                  <dl className="mt-5 flex max-w-[65ch] flex-col gap-5">
                    {points.map(({ label, text }) => (
                      <div key={label}>
                        <dt className="font-medium">{label}</dt>
                        <dd className="mt-1 leading-relaxed text-muted-foreground">{text}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
            <p className="flex flex-wrap items-center justify-between gap-x-4 rounded-3xl bg-card px-5 py-3 shadow-soft sm:px-8">
              Still have a question?
              <Link
                href="/contact"
                className={cn(TEXT_LINK, "inline-flex min-h-11 items-center gap-2")}
              >
                Contact us
                <ArrowRightIcon aria-hidden className="size-4" />
              </Link>
            </p>
          </div>
        </div>
      </div>
    </InfoPage>
  );
}

function Contents({
  contents,
  className,
}: {
  contents: { id: string; title: string }[];
  className?: string;
}) {
  return (
    <ol className={cn("text-sm text-muted-foreground", className)}>
      {contents.map(({ id, title }, index) => (
        <li key={id}>
          <a
            href={`#${id}`}
            className="flex min-h-11 items-center gap-2.5 rounded-xl py-2 outline-none hover:text-brand-text hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 @4xl:min-h-9 @4xl:px-3"
          >
            <span className="tabular-nums">{index + 1}.</span>
            {title}
          </a>
        </li>
      ))}
    </ol>
  );
}
