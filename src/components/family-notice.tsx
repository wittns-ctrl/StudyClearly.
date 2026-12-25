import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { loadFamily } from "@/lib/families";
import { namePeople } from "@/lib/family";
import { cn } from "@/lib/utils";

/** Reminds a learner who sees their progress, or that somebody asks to. */
export async function FamilyNotice({ userId }: { userId: string }) {
  const { parents } = await loadFamily(userId);
  if (parents.length === 0) return null;
  const asking = parents.filter(({ isAccepted }) => !isAccepted);
  const seeing = namePeople(parents.filter((p) => p.isAccepted).map((p) => p.relation));
  return (
    <section
      aria-label="Family"
      className="flex items-center justify-between gap-3 rounded-3xl bg-card p-5 shadow-soft"
    >
      <p className="text-sm">
        {asking.length > 0
          ? `${namePeople(asking.map((p) => p.relation))} would like to see your progress.`
          : `${seeing} can see your study days, topics and badges.`}
      </p>
      <Link
        href="/family"
        className={cn(
          buttonVariants({ size: "lg", variant: asking.length > 0 ? "default" : "outline" }),
          "shrink-0",
        )}
      >
        {asking.length > 0 ? "Answer" : "Manage"}
      </Link>
    </section>
  );
}
