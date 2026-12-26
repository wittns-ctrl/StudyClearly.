import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** One part of the settings: an icon and a title, what it is for, and the controls. */
export function SettingsCard({
  id,
  icon: Icon,
  title,
  description,
  isDanger = false,
  action,
  children,
}: {
  /** For the links in the list of settings. */
  id?: string;
  icon: LucideIcon;
  title: string;
  description: React.ReactNode;
  isDanger?: boolean;
  /** A button beside the title, or below it on phones. */
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id && `${id}-title`}
      className={cn(
        "scroll-mt-24 rounded-3xl bg-card p-5 shadow-soft sm:p-7",
        isDanger && "border border-destructive/30",
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3.5">
          <span
            aria-hidden
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              isDanger ? "bg-destructive/10 text-destructive" : "bg-brand-soft text-brand-text",
            )}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id={id && `${id}-title`} className="text-lg font-medium tracking-tight">
              {title}
            </h2>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {action}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </section>
  );
}

/** A line with a name, its value or a short text, and a button on the right. */
export function SettingsRow({
  label,
  children,
  action,
}: {
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <h3 className="text-sm font-medium">{label}</h3>
        <div className="text-sm wrap-anywhere text-muted-foreground">{children}</div>
      </div>
      {action}
    </div>
  );
}
