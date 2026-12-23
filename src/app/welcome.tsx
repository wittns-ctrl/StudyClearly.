import {
  ChartSplineIcon,
  CheckIcon,
  CodeXmlIcon,
  LinkIcon,
  PaperclipIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  WandSparklesIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { LegalLinks } from "@/components/legal-links";
import { LogoMark } from "@/components/logo";
import { PageBand } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { PAID_PLANS, PLANS, type PlanId } from "@/lib/plans";
import { cn } from "@/lib/utils";

/** The top of the home page for visitors. The question box overlaps its lower edge. */
export function WelcomeHero() {
  return (
    <PageBand width="max-w-6xl" className="pt-8 pb-28 sm:pt-16 sm:pb-36">
      <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col items-center gap-4 text-center sm:gap-5 lg:items-start lg:text-left">
          <p className="flex items-center gap-2 rounded-full border bg-card py-1 pr-3.5 pl-1 text-sm">
            <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">
              <SparklesIcon aria-hidden className="size-4" />
            </span>
            Your AI study assistant
          </p>
          <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-6xl">
            Study answers that fit <span className="text-brand">how you learn</span>
          </h1>
          <p className="max-w-lg text-balance text-muted-foreground sm:text-lg">
            Ask any study question and get a clear answer at your level. Try 3 questions free,
            without an account.
          </p>
        </div>
        <SampleChat />
      </div>
    </PageBand>
  );
}

function SampleChat() {
  return (
    <figure className="hidden flex-col gap-4 lg:flex">
      <figcaption className="sr-only">An example chat</figcaption>
      <p className="max-w-xs rotate-1 self-end rounded-3xl rounded-br-lg bg-primary px-5 py-3 text-primary-foreground">
        Why does ice float on water?
      </p>
      <div className="flex max-w-md -rotate-1 gap-3 rounded-3xl rounded-bl-lg bg-white p-5 text-[#0b1a24] shadow-2xl">
        <LogoMark className="size-8" />
        <p>
          Ice is <strong>less dense</strong> than liquid water. When water freezes, its molecules
          lock into an open pattern with more space between them, so the same amount of water takes
          up more room.
        </p>
      </div>
      <p className="mr-6 flex items-center gap-2 self-end rounded-full border bg-card px-4 py-2 text-sm">
        <WandSparklesIcon aria-hidden className="size-4 text-brand" />
        Give an example
      </p>
    </figure>
  );
}

const STEPS = [
  {
    title: "Choose a subject",
    text: "Pick the one you are studying, or General for any question.",
  },
  { title: "Ask your question", text: "Use your own words, in the language you study in." },
  {
    title: "Make it fit",
    text: "Tap Simpler, Shorter, More detail or Give an example until it is clear.",
  },
];

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: SlidersHorizontalIcon,
    title: "Made for your level",
    text: "From primary school to university, step by step, with examples or as a short summary.",
  },
  {
    icon: ChartSplineIcon,
    title: "Graphs and diagrams",
    text: "See formulas, graphs, timelines and diagrams drawn inside the answer.",
  },
  {
    icon: CodeXmlIcon,
    title: "Code you can run",
    text: "Edit and run Python, JavaScript and web pages in your browser, and get errors explained.",
  },
  {
    icon: PaperclipIcon,
    title: "Ask about your notes",
    text: "Attach a photo, PDF or Word file to your question. Needs a free account.",
  },
  {
    icon: LinkIcon,
    title: "Links you can trust",
    text: "Answers come with links to learn more, chosen by our team and not by the AI.",
  },
  {
    icon: SparklesIcon,
    title: "Your chats, saved",
    text: "With a free account you can search old chats and carry on where you stopped.",
  },
];

/** The rest of the home page for visitors. */
export function WelcomeSections() {
  return (
    <>
      <Section id="how-it-works" title="How it works">
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ title, text }, index) => (
            <li key={title} className={CARD}>
              <span
                aria-hidden
                className="grid size-10 place-items-center rounded-full bg-brand-soft font-semibold text-brand-text"
              >
                {index + 1}
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section id="features" title="More than a chat">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className={CARD}>
              <span
                aria-hidden
                className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand-text"
              >
                <Icon className="size-5" />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </Section>
      <Section id="plans" title="Simple plans">
        <ul className="grid gap-4 md:grid-cols-3">
          {(["free", ...PAID_PLANS] as PlanId[]).map((plan) => {
            const { label, priceUsd, questionsPerDay, unlimited } = PLANS[plan];
            return (
              <li key={plan} className={CARD}>
                <h3 className="font-semibold">{label}</h3>
                <p>
                  <span className="text-3xl font-semibold tracking-tight">${priceUsd}</span>
                  <span className="text-muted-foreground"> / month</span>
                </p>
                <p className="flex items-center gap-2 text-sm">
                  <CheckIcon aria-hidden className="size-4 text-brand" />
                  {unlimited
                    ? "Unlimited questions, with fair use"
                    : `${questionsPerDay} questions a day`}
                </p>
              </li>
            );
          })}
        </ul>
        <Link
          href="/plans"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "self-center")}
        >
          Compare plans
        </Link>
      </Section>
      <PageBand className="mt-8 pt-14 pb-8 sm:pt-16 sm:pb-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">
            Ready for answers you can use?
          </h2>
          <p className="text-muted-foreground">
            A free account gives you {PLANS.free.questionsPerDay} questions every day.
          </p>
          <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "px-6")}>
            Create a free account
          </Link>
          <div className="mt-8 w-full border-t pt-4">
            <LegalLinks />
          </div>
        </div>
      </PageBand>
    </>
  );
}

const CARD = "flex flex-col gap-2.5 rounded-3xl bg-card p-5 shadow-soft";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="mx-auto flex w-full max-w-5xl scroll-mt-4 flex-col gap-6 px-4 py-8 sm:py-10"
    >
      <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
      {children}
    </section>
  );
}
