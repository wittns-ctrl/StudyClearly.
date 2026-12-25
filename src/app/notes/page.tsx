import { NotebookPenIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CategoryTile } from "@/components/category-tile";
import { BandPage, LoadingCard } from "@/components/page-band";
import { PendingLabel } from "@/components/pending-label";
import { SearchForm } from "@/components/search-form";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { CATEGORIES } from "@/lib/categories";
import { getShelf, listNotes } from "@/lib/notes";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import { countNotes, NoteList, shownFrom } from "./note-list";

export const metadata: Metadata = { title: "Notes" };

const LATEST = 5;
const CARD = "rounded-3xl bg-card px-5 pt-5 pb-2 shadow-soft";

export default function NotesPage({ searchParams }: PageProps<"/notes">) {
  return (
    <BandPage
      title="Notes"
      aside={
        <Link href="/notes/new" className={buttonVariants({ size: "lg" })}>
          New note
        </Link>
      }
    >
      <Suspense fallback={<LoadingCard />}>
        <Notes searchParams={searchParams} />
      </Suspense>
    </BandPage>
  );
}

async function Notes({ searchParams }: Pick<PageProps<"/notes">, "searchParams">) {
  await requireUser();
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().slice(0, MAX_QUESTION_LENGTH);
  const shown = query ? shownFrom(params.n) : LATEST;
  const [{ folders, subjects }, notes] = await Promise.all([
    getShelf(),
    listNotes({ query }, shown + 1),
  ]);
  const used = CATEGORIES.filter(
    ({ id }) => subjects[id] || folders.some(({ category }) => category === id),
  );

  if (!query && used.length === 0) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <NotebookPenIcon aria-hidden className="size-6 text-brand" />
        <h2 className="font-medium">No notes yet</h2>
        <p className="text-muted-foreground">
          Tap <strong>Save to notes</strong> under an answer to keep it, or write a note in your own
          words. Then quiz yourself on it, or turn it into flashcards.
        </p>
        <Link href="/notes/new" className={buttonVariants({ size: "lg" })}>
          Write my first note
        </Link>
      </section>
    );
  }

  return (
    <>
      <div className="rounded-3xl bg-card p-3 shadow-soft">
        <SearchForm path="/notes" label="Search my notes" query={query} />
      </div>
      {query ? (
        <>
          <p role="status" className="text-sm text-muted-foreground">
            {notes.length === 0
              ? `No notes contain “${query}”.`
              : `${notes.length > shown ? `More than ${shown}` : notes.length} ${
                  notes.length === 1 ? "note contains" : "notes contain"
                } “${query}”.`}{" "}
            <Link href="/notes" className="inline-block py-1 underline underline-offset-4">
              <PendingLabel>Show all notes</PendingLabel>
            </Link>
          </p>
          {notes.length > 0 && (
            <section aria-label="Notes found" className="rounded-3xl bg-card px-5 py-2 shadow-soft">
              <NoteList notes={notes} shown={shown} path="/notes" query={query} withSubject />
            </section>
          )}
        </>
      ) : (
        <>
          <section className={CARD}>
            <h2 className="font-medium">Your subjects</h2>
            <ul className="mt-1 divide-y">
              {used.map(({ id, label }) => {
                const inside = folders.filter(({ category }) => category === id).length;
                return (
                  <li key={id}>
                    <Link
                      href={`/notes/subject/${id}`}
                      className="flex items-center gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                    >
                      <CategoryTile category={id} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-medium">{label}</span>
                        <span className="text-sm text-muted-foreground">
                          {countNotes(subjects[id] ?? 0)}
                          {inside > 0 && ` · ${inside} ${inside === 1 ? "folder" : "folders"}`}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          {notes.length > 0 && (
            <section className={CARD}>
              <h2 className="font-medium">Latest notes</h2>
              <NoteList notes={notes.slice(0, LATEST)} shown={LATEST} path="/notes" withSubject />
            </section>
          )}
        </>
      )}
    </>
  );
}
