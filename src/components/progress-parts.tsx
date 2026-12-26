import { AwardIcon, CircleDashedIcon, SproutIcon, TrophyIcon } from "lucide-react";
import { CategoryTile } from "@/components/category-tile";
import { LocalDate } from "@/components/local-date";
import { CATEGORIES } from "@/lib/categories";
import { noon } from "@/lib/flashcards";
import type { TopicLevel } from "@/lib/progress";
import type { Badge } from "@/lib/study-progress";
import { cn } from "@/lib/utils";

// Shown to a learner on the progress map, and to a parent.

const LEVELS: Record<TopicLevel, { label: string; icon: typeof SproutIcon; look: string }> = {
  strong: { label: "Strong", icon: TrophyIcon, look: "bg-primary text-primary-foreground" },
  learning: { label: "Learning", icon: SproutIcon, look: "bg-brand-soft text-brand-text" },
  new: { label: "New", icon: CircleDashedIcon, look: "bg-muted text-foreground" },
};

export function LevelBadge({ level }: { level: TopicLevel }) {
  const { label, icon: Icon, look } = LEVELS[level];
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium",
        look,
      )}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </span>
  );
}

/** Topics under their subjects. `children` shows one of them, as a list item. */
export function TopicsBySubject<T extends { category: string }>({
  topics,
  children,
}: {
  topics: T[];
  children: (topic: T) => React.ReactNode;
}) {
  return CATEGORIES.map(({ id, label }) => {
    const own = topics.filter(({ category }) => category === id);
    if (own.length === 0) return null;
    return (
      <div key={id} className="mt-5">
        <h3 className="flex items-center gap-2.5 font-medium">
          <CategoryTile category={id} className="size-7 [&_svg]:size-4" />
          {label}
        </h3>
        <ul className="mt-1 divide-y">{own.map(children)}</ul>
      </div>
    );
  });
}

export function BadgeList({ badges }: { badges: Badge[] }) {
  return (
    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
      {badges.map(({ topicId, name, earnedOn }) => (
        <li key={topicId} className="flex items-center gap-3 rounded-2xl bg-brand-soft p-3">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            <AwardIcon className="size-5" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-medium wrap-anywhere">{name}</span>
            <span className="text-sm">
              <LocalDate iso={noon(earnedOn)} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
