import {
  CodeXmlIcon,
  FlaskConicalIcon,
  LandmarkIcon,
  LanguagesIcon,
  LightbulbIcon,
  SigmaIcon,
  type LucideIcon,
} from "lucide-react";
import { findCategory, type CategoryId } from "@/lib/categories";
import { cn } from "@/lib/utils";

const LOOKS: Record<CategoryId, { icon: LucideIcon; color: string }> = {
  general: { icon: LightbulbIcon, color: "from-[#38cdbb] to-[#0f766e]" },
  mathematics: { icon: SigmaIcon, color: "from-[#ab98f2] to-[#7a5fdc]" },
  sciences: { icon: FlaskConicalIcon, color: "from-[#7cc56a] to-[#3d8a35]" },
  languages: { icon: LanguagesIcon, color: "from-[#f194b8] to-[#d0558a]" },
  humanities_history: { icon: LandmarkIcon, color: "from-[#efb54f] to-[#bd7a12]" },
  computer_science: { icon: CodeXmlIcon, color: "from-[#7fb5ea] to-[#3a7cc4]" },
};

/** A subject's coloured icon. Always shown beside its name, so it is hidden from screen readers. */
export function CategoryTile({ category, className }: { category: string; className?: string }) {
  const { icon: Icon, color } = LOOKS[findCategory(category)?.id ?? "general"];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-[0.7rem] bg-linear-to-br text-white shadow-sm [&_svg]:size-4.5",
        color,
        className,
      )}
    >
      <Icon />
    </span>
  );
}

/** A subject's icon on its own, in the colour of the words beside it. */
export function CategoryIcon({
  category,
  className,
}: {
  category: CategoryId;
  className?: string;
}) {
  const { icon: Icon } = LOOKS[category];
  return <Icon aria-hidden className={className} />;
}
