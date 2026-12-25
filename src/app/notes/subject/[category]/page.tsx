import { FolderIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CategoryTile } from "@/components/category-tile";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { getShelf, listNotes } from "@/lib/notes";
import { AddFolderButton } from "../../folder-dialogs";
import { countNotes, NoteList, shownFrom } from "../../note-list";

export const metadata: Metadata = { title: "Notes" };

export default function SubjectPage(props: PageProps<"/notes/subject/[category]">) {
  return (
    <BandPage
      title="Notes"
      aside={
        <Link href="/notes" className={buttonVariants({ variant: "outline", size: "lg" })}>
          All notes
        </Link>
      }
    >
      <Suspense fallback={<LoadingCard />}>
        <Subject {...props} />
      </Suspense>
    </BandPage>
  );
}

async function Subject({ params, searchParams }: PageProps<"/notes/subject/[category]">) {
  await requireUser();
  const [{ category }, { n }] = await Promise.all([params, searchParams]);
  const subject = findCategory(category);
  if (!subject) notFound();
  const shown = shownFrom(n);
  const [shelf, notes] = await Promise.all([
    getShelf(),
    listNotes({ category: subject.id }, shown + 1),
  ]);
  const folders = shelf.folders.filter((folder) => folder.category === subject.id);

  return (
    <>
      <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft">
        <div className="flex items-center gap-3">
          <CategoryTile category={subject.id} />
          <div className="min-w-0">
            <h2 className="text-lg leading-snug font-semibold">{subject.label}</h2>
            <p className="text-sm text-muted-foreground">
              {countNotes(shelf.subjects[subject.id] ?? 0)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/notes/new?subject=${subject.id}`}
            className={buttonVariants({ size: "lg" })}
          >
            New note
          </Link>
          <AddFolderButton category={subject.id} />
        </div>
      </section>
      {folders.length > 0 && (
        <section className="rounded-3xl bg-card px-5 pt-5 pb-2 shadow-soft">
          <h2 className="font-medium">Folders</h2>
          <ul className="mt-1 divide-y">
            {folders.map((folder) => (
              <li key={folder.id}>
                <Link
                  href={`/notes/folder/${folder.id}`}
                  className="flex min-h-12 items-center gap-3 rounded-xl py-2 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <FolderIcon aria-hidden className="size-5 shrink-0 text-brand" />
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">{folder.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {countNotes(folder.notes)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {notes.length > 0 && (
        <section className="rounded-3xl bg-card px-5 pt-5 pb-2 shadow-soft">
          <h2 className="font-medium">{folders.length > 0 ? "Not in a folder" : "Your notes"}</h2>
          <NoteList notes={notes} shown={shown} path={`/notes/subject/${subject.id}`} />
        </section>
      )}
    </>
  );
}
