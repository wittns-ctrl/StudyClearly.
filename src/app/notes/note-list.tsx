import Link from "next/link";
import { CategoryTile } from "@/components/category-tile";
import { LocalDate } from "@/components/local-date";
import { PendingLabel } from "@/components/pending-label";
import { buttonVariants } from "@/components/ui/button";
import { findCategory } from "@/lib/categories";
import { MAX_NOTES } from "@/lib/note";
import type { NoteSummary } from "@/lib/notes";

const PAGE_SIZE = 30;

/** How many notes to show, from "n" in the address. */
export function shownFrom(n: string | string[] | undefined): number {
  const requested = Number(n);
  return Number.isInteger(requested)
    ? Math.min(Math.max(requested, PAGE_SIZE), MAX_NOTES)
    : PAGE_SIZE;
}

/** Notes as links. Give one more than `shown`, to tell whether there are more. */
export function NoteList({
  notes,
  shown,
  path,
  query,
  withSubject = false,
}: {
  notes: NoteSummary[];
  shown: number;
  /** This page, for "Show more". */
  path: string;
  query?: string;
  /** On pages with more than one subject. */
  withSubject?: boolean;
}) {
  const more = new URLSearchParams({ ...(query && { q: query }), n: String(shown + PAGE_SIZE) });
  return (
    <>
      <ul className="flex flex-col divide-y">
        {notes.slice(0, shown).map((note) => (
          <li key={note.id}>
            <Link
              href={`/notes/${note.id}`}
              className="flex gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              {withSubject && <CategoryTile category={note.category} className="mt-0.5" />}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-medium wrap-anywhere">{note.title}</span>
                <span className="text-sm text-muted-foreground wrap-anywhere">
                  {withSubject && `${findCategory(note.category)?.label ?? "General"} · `}
                  {withSubject && note.folder && `${note.folder} · `}
                  <LocalDate iso={note.updatedAt} />
                </span>
                {note.snippet && (
                  <span className="line-clamp-2 text-sm text-muted-foreground wrap-anywhere">
                    {note.snippet}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {notes.length > shown && (
        <Link
          href={`${path}?${more}`}
          scroll={false}
          className={buttonVariants({ variant: "outline", size: "lg", className: "my-3 w-full" })}
        >
          <PendingLabel>Show more</PendingLabel>
        </Link>
      )}
    </>
  );
}

export const countNotes = (count: number) => `${count} ${count === 1 ? "note" : "notes"}`;
