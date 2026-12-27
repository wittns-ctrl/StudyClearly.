import {
  ArrowUpRightIcon,
  ChartSplineIcon,
  MessageCircleIcon,
  PaperclipIcon,
  PlayIcon,
  SparklesIcon,
  WandSparklesIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Children } from "react";
import { AskLink } from "@/components/ask-link";
import { CategoryIcon } from "@/components/category-tile";
import { Arrow, DARK_PILL, Em, PILL } from "@/components/accents";
import { FloatingBar } from "@/components/floating-bar";
import { LogoMark } from "@/components/logo";
import { PlanFeatures, PlanPrice } from "@/components/plan-details";
import { ForestScene } from "@/components/scenery/forest-scene";
import { WindButton } from "@/components/scenery/wind-button";
import { WindScene } from "@/components/scenery/wind-scene";
import { CATEGORIES } from "@/lib/categories";
import { paymentsReady } from "@/lib/dodo";
import { PAID_PLANS, PLANS, type PlanId } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { AppDownloads } from "./app-downloads";

const PAGE = "mx-auto w-[calc(100%-2rem)] max-w-5xl";
const HEADING = "text-3xl leading-[1.15] font-medium tracking-tight text-balance sm:text-4xl";
const TEXT = "text-sm leading-relaxed text-muted-foreground";
/** Frosted glass over scenery. Tinted enough for white words without the blur, too. */
const GLASS =
  "rounded-2xl border border-white/20 bg-[#1d3a2c]/70 text-white md:bg-[#1d3a2c]/50 md:backdrop-blur-md";
const HALF = "(min-width: 768px) 32rem, 100vw";

/** The forest at the top, and everything above the question box. */
export function WelcomeHero() {
  return (
    <>
      <TopBar />
      <section className="relative isolate flex flex-col pt-20 pb-56 sm:min-h-[min(58vw,56rem)] sm:pb-64">
        <ForestScene sizes="(min-width: 640px) 100vw, 240vw" className="mask-b-from-80%" />
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 pt-12 text-center sm:gap-5 sm:pt-[4.5vw]">
          <h1 className="text-[2.6rem] leading-[1.08] font-medium tracking-[-0.04em] sm:text-6xl lg:text-7xl">
            Clear study answers built for <Em>how you learn</Em>
          </h1>
          <p className="max-w-xl text-balance sm:text-lg">
            Sage explains any study question at your level, step by step or with examples, so the
            first answer already makes sense
          </p>
          <AskLink className={cn(PILL, "bg-card/90 hover:bg-card")}>
            Ask your first question
            <Arrow />
          </AskLink>
        </div>
        <div className="absolute right-4 bottom-4 sm:right-6">
          <WindButton />
        </div>
      </section>

      <section
        id="subjects"
        className={cn(PAGE, "flex scroll-mt-24 flex-col items-center gap-4 pt-6 pb-16")}
      >
        <h2 className="text-sm text-muted-foreground">One helper for every subject</h2>
        <ul className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm font-semibold text-muted-foreground">
          {CATEGORIES.map(({ id, label }) => (
            <li key={id} className="flex items-center gap-2">
              <CategoryIcon category={id} className="size-5" />
              {label}
            </li>
          ))}
        </ul>
      </section>

      <section className={cn(PAGE, "grid items-center gap-8 pb-20 md:grid-cols-2 md:gap-14")}>
        <div className="relative isolate grid aspect-[10/7] place-items-center overflow-hidden rounded-3xl p-5 sm:p-7">
          <WindScene src="/scenery/sunrise.webp" sizes={HALF} grassTop={0.55} />
          <div
            className={cn(
              GLASS,
              "grid size-full place-content-center justify-items-center gap-3 bg-[#1d3a3c]/60 text-center md:bg-[#1d3a3c]/25",
            )}
          >
            <LogoMark className="size-16 rounded-2xl shadow-lg" />
            <p className="text-2xl tracking-tight sm:text-3xl">3 free questions</p>
            <p>No account needed</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-4">
          <h2 className={HEADING}>
            Try Sage before you <Em>sign up</Em>
          </h2>
          <p className={TEXT}>
            Ask three questions right now, on this page. Nothing to install, no card and no account.
          </p>
          <p className={TEXT}>
            Like the answers? A free account gives you {PLANS.free.questionsPerDay} questions every
            day and keeps your chats.
          </p>
          <AskLink className={DARK_PILL}>
            Ask now
            <Arrow light />
          </AskLink>
        </div>
      </section>

      <section
        id="features"
        className={cn(PAGE, "grid scroll-mt-28 items-end gap-4 pb-8 md:grid-cols-2 md:gap-14")}
      >
        <h2 className={HEADING}>
          Your everyday study <Em>toolkit</Em>
        </h2>
        <p className={TEXT}>
          Type a question below, in the language you study in. You get a direct explanation with
          formulas, graphs and diagrams where they help, and links to learn more that our team
          chose.
        </p>
      </section>
    </>
  );
}

/** Behind the question box. */
export function AskScenery() {
  return (
    <WindScene
      src="/scenery/green-valley.webp"
      sizes="(min-width: 1024px) 64rem, 200vw"
      grassTop={0.42}
    />
  );
}

/** The rest of the visitor home page, under the question box. */
export function WelcomeSections() {
  return (
    <>
      <section className={cn(PAGE, "grid gap-4 pt-6 md:grid-cols-2")}>
        <FeatureCard
          title="Answers you can shape"
          text="Not clear yet? One tap makes an answer simpler, shorter or more detailed, or adds an example. Set your level once and every answer follows it."
          src="/scenery/peaks.webp"
          grassTop={0.5}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Tile icon={WandSparklesIcon} title="Make it simpler" note="1 tap" />
            <Tile icon={SparklesIcon} title="Give an example" note="1 tap" />
          </div>
        </FeatureCard>
        <FeatureCard
          title="Code you can run"
          text="Learning to program? Edit and run Python, JavaScript and web pages in your browser, and get any error explained."
          src="/scenery/hill.webp"
          grassTop={0.3}
        >
          <div className={cn(GLASS, "flex flex-col gap-3 p-4")}>
            <p className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-white/20 px-2.5 py-1">Python</span>
              <span className="flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1">
                <PlayIcon aria-hidden className="size-3" />
                Run
              </span>
            </p>
            <pre className="border-l-3 border-white/80 pl-3 font-mono text-sm leading-relaxed">
              {"for n in range(1, 4):\n    print(n * n)"}
            </pre>
            <p className="self-start rounded-full bg-white/20 px-2.5 py-1 font-mono text-xs">
              1 4 9
            </p>
          </div>
        </FeatureCard>
      </section>

      <section className={cn(PAGE, "grid items-center gap-8 py-20 md:grid-cols-2 md:gap-14")}>
        <div className="flex flex-col items-start gap-4">
          <h2 className={HEADING}>
            One account, saved on <Em>every device</Em>
          </h2>
          <p className={TEXT}>
            Start on your phone and carry on at a computer. Your chats are saved to your account, so
            you can search them and pick up where you stopped. You can also ask about a photo, PDF
            or Word file.
          </p>
          <Link href="/signup" className={DARK_PILL}>
            Create a free account
            <Arrow light />
          </Link>
        </div>
        <div className="relative isolate h-104 overflow-hidden rounded-3xl px-8 pt-8 sm:px-14">
          <WindScene src="/scenery/mountains.webp" focus={[0.35, 1]} sizes={HALF} grassTop={0.52} />
          <PhonePreview />
        </div>
      </section>

      <section id="apps" className={cn(PAGE, "flex scroll-mt-28 flex-col gap-8 pb-20")}>
        <div className="flex flex-col items-center gap-3 text-center">
          <h2 className={HEADING}>
            Get the <Em>Sage app</Em>
          </h2>
          <p className={cn(TEXT, "max-w-md")}>
            The same Sage, free, in a window of its own. The apps need internet, like the website.
            On an iPhone, iPad or Mac, use Sage in your browser.
          </p>
        </div>
        <AppDownloads />
      </section>

      <Pricing />

      <section className={PAGE}>
        <div className="relative isolate flex flex-col items-center gap-4 overflow-hidden rounded-3xl bg-card px-4 pt-16 pb-44 text-center sm:pb-52">
          <WindScene
            src="/scenery/meadow.webp"
            focus={[0.1, 1]}
            sizes="(min-width: 1024px) 64rem, 220vw"
            grassTop={0.55}
            className="top-auto h-52 sm:h-72"
          />
          <h2 className={HEADING}>
            Ready for answers you can <Em>use?</Em>
          </h2>
          <p className={cn(TEXT, "max-w-md")}>
            Create a free account and ask your next question in a minute.
          </p>
          <Link href="/signup" className={DARK_PILL}>
            Sign up free
            <Arrow light />
          </Link>
        </div>
      </section>

      <Footer />
    </>
  );
}

function Pricing() {
  return (
    <section id="pricing" className={cn(PAGE, "flex scroll-mt-28 flex-col gap-8 pb-20")}>
      <div className="flex flex-col items-center gap-3 text-center">
        <h2 className={HEADING}>
          Start free, pay only for <Em>more</Em>
        </h2>
        <p className={cn(TEXT, "max-w-md")}>
          {paymentsReady()
            ? "Paid plans are billed monthly in US dollars, tax included. Cancel any time."
            : "Paid plans are coming soon. You can start with the Free plan today."}
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {(["free", ...PAID_PLANS] as PlanId[]).map((plan) => (
          <li key={plan} className="flex flex-col gap-5 rounded-3xl border bg-card p-6">
            <div className="flex flex-col gap-1">
              <h3 className="text-lg font-medium">{PLANS[plan].label}</h3>
              <PlanPrice plan={plan} />
            </div>
            <PlanFeatures plan={plan} />
            <Link
              href="/signup"
              className={cn(
                plan === "free" ? DARK_PILL : cn(PILL, "bg-muted hover:bg-border"),
                "justify-between",
              )}
            >
              {plan === "free" ? "Sign up free" : `Sign up for ${PLANS[plan].label}`}
              <Arrow light={plan === "free"} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TopBar() {
  return (
    <FloatingBar overlay>
      <Link href="/" className="flex h-11 items-center gap-2.5 text-xl font-bold tracking-tight">
        <LogoMark />
        Sage
      </Link>
      <nav aria-label="Main menu" className="contents">
        <div className="hidden items-center gap-7 text-sm md:flex">
          <a href="#subjects" className="py-3 hover:underline">
            Subjects
          </a>
          <a href="#features" className="py-3 hover:underline">
            Features
          </a>
          <a href="#apps" className="py-3 hover:underline">
            Apps
          </a>
          <a href="#pricing" className="py-3 hover:underline">
            Pricing
          </a>
          <Link href="/login" className="py-3 hover:underline">
            Log in
          </Link>
        </div>
        <div className="flex items-center gap-1">
          <Link href="/login" className="px-3 py-3 text-sm font-medium md:hidden">
            Log in
          </Link>
          <Link href="/signup" className={cn(PILL, "bg-card/90 hover:bg-card")}>
            Sign up<span className="-ml-3 hidden sm:inline">free</span>
            <Arrow />
          </Link>
        </div>
      </nav>
    </FloatingBar>
  );
}

function FeatureCard({
  title,
  text,
  src,
  grassTop,
  children,
}: {
  title: string;
  text: string;
  src: string;
  grassTop: number;
  children: React.ReactNode;
}) {
  return (
    <div className="relative isolate flex flex-col gap-3 overflow-hidden rounded-3xl bg-card p-5 sm:p-7">
      <WindScene src={src} sizes={HALF} grassTop={grassTop} className="top-auto h-72 sm:h-80" />
      <h3 className="text-2xl font-medium tracking-tight">{title}</h3>
      <p className={cn(TEXT, "max-w-sm")}>{text}</p>
      <AskLink className="flex h-11 items-center gap-6 self-start rounded-full bg-muted px-4 text-sm font-medium hover:bg-border">
        Try it
        <ArrowUpRightIcon aria-hidden className="size-4" />
      </AskLink>
      <div className="mt-auto pt-36">{children}</div>
    </div>
  );
}

function Tile({ icon: Icon, title, note }: { icon: LucideIcon; title: string; note: string }) {
  return (
    <div className={cn(GLASS, "flex flex-col gap-3 p-3.5")}>
      <Icon aria-hidden className="size-5" />
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-6 flex items-center justify-between rounded-full bg-white/20 py-1 pr-1 pl-3 text-xs">
        {note}
        <Arrow light small />
      </p>
    </div>
  );
}

const SAVED = [
  { icon: MessageCircleIcon, title: "Why is the sky blue?", note: "Sciences" },
  { icon: ChartSplineIcon, title: "Graph of y = x² − 4", note: "Mathematics" },
  { icon: PaperclipIcon, title: "Explain my notes", note: "biology-notes.pdf" },
];

/** A picture of the saved chats on a phone. */
function PhonePreview() {
  return (
    <figure
      className={cn(
        GLASS,
        "mx-auto flex h-full max-w-72 flex-col gap-3 rounded-t-[2rem] rounded-b-none border-b-0 p-4",
      )}
    >
      <figcaption className="flex items-center justify-between pb-1 text-lg font-medium">
        My chats
        <LogoMark className="size-8" />
      </figcaption>
      {SAVED.map(({ icon: Icon, title, note }) => (
        <div key={title} className="flex items-center gap-3 rounded-2xl bg-white/15 p-3">
          <Icon aria-hidden className="size-5 shrink-0" />
          <p className="min-w-0 text-sm font-medium">
            {title}
            <span className="block text-xs font-normal">{note}</span>
          </p>
        </div>
      ))}
      <p className="mt-1 flex items-center justify-between rounded-full bg-white/20 py-1 pr-1 pl-4 text-sm">
        New chat
        <Arrow light small />
      </p>
    </figure>
  );
}

function Footer() {
  return (
    <footer className="relative isolate mt-20 overflow-hidden">
      <WindScene
        src="/scenery/valley-pass.webp"
        sizes="(min-width: 640px) 100vw, 200vw"
        word="Sage"
        className="top-auto h-[max(23rem,50vw)] mask-t-from-85%"
      />
      <div className={cn(PAGE, "flex flex-col gap-10 pb-[max(21rem,52vw)] md:gap-12")}>
        <div className="grid gap-10 md:grid-cols-[1fr_auto] md:gap-16">
          <div className="flex flex-col gap-3">
            <h2 className={cn(HEADING, "max-w-sm")}>
              Study help that fits <Em>your day</Em>
            </h2>
            <p className={cn(TEXT, "max-w-xs")}>
              Clear explanations at your level, whenever you get stuck.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="grid grid-cols-3 gap-x-4 text-sm sm:gap-x-12 md:gap-x-16"
          >
            <FooterLinks title="Explore">
              <a href="#features">Features</a>
              <a href="#subjects">Subjects</a>
              <a href="#apps">Apps</a>
              <a href="#pricing">Pricing</a>
            </FooterLinks>
            <FooterLinks title="Account">
              <Link href="/signup">Sign up free</Link>
              <Link href="/login">Log in</Link>
              <Link href="/contact">Contact us</Link>
            </FooterLinks>
            <FooterLinks title="Legal">
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/refunds">Refunds</Link>
            </FooterLinks>
          </nav>
        </div>
        <div className="flex flex-col gap-1 border-t pt-5 text-xs text-muted-foreground">
          <div className="flex flex-col gap-1 sm:flex-row sm:justify-between">
            <p>© 2026 Sage</p>
            <p>Sage can make mistakes. Check important facts.</p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
            <p className="pt-2 sm:pt-0">
              Developed by{" "}
              <span className="font-medium text-foreground">MUGISHA Witness Bienvenue</span>
            </p>
            <a
              href="mailto:mugishawitness15@gmail.com"
              className="flex min-h-11 items-center self-start rounded-md underline underline-offset-4 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              mugishawitness15@gmail.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterLinks({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="pb-1.5 font-medium">{title}</h3>
      <ul className="text-muted-foreground [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-md [&_a]:underline-offset-4 [&_a]:outline-none [&_a:focus-visible]:ring-3 [&_a:focus-visible]:ring-ring/60 [&_a:hover]:text-brand-text [&_a:hover]:underline md:[&_a]:min-h-9">
        {Children.toArray(children).map((link, index) => (
          <li key={index}>{link}</li>
        ))}
      </ul>
    </div>
  );
}
