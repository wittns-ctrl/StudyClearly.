import Link from "next/link";
import { SUPPORT_EMAIL } from "@/lib/support";

const LINK = "inline-block py-2 underline underline-offset-4";

/** Dodo Payments requires these to be easy to find on the site. */
export function LegalLinks() {
  return (
    <nav
      aria-label="Legal and support"
      className="flex flex-wrap justify-center gap-x-4 text-sm text-muted-foreground"
    >
      <Link href="/plans" className={LINK}>
        Plans
      </Link>
      <Link href="/terms" className={LINK}>
        Terms
      </Link>
      <Link href="/refunds" className={LINK}>
        Refunds
      </Link>
      <Link href="/privacy" className={LINK}>
        Privacy
      </Link>
      {SUPPORT_EMAIL && (
        <a href={`mailto:${SUPPORT_EMAIL}`} className={LINK}>
          Contact us
        </a>
      )}
    </nav>
  );
}
