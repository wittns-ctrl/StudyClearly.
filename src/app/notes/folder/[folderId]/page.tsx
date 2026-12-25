import { FolderIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { getShelf, listNotes } from "@/lib/notes";
import { FolderActions } from "../../folder-dialogs";
import { countNotes, NoteList, shownFrom } from "../../note-list";

export const metadata: Metadata = { title: "Notes" };

export default function FolderPage(props: PageProps<"/notes/folder/[folderId]">) {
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
        <Folder {...props} />
      </Suspense>
    </BandPage>
  );
}

async function Folder({ params, searchParams }: PageProps<"/notes/folder/[folderId]">) {
  await requireUser();
  const [{ folderId }, { n }] = await Promise.all([params, searchParams]);
  const folder = (await getShelf()).folders.find(({ id }) => String(id) === folderId);
  if (!folder) notFound();
  const shown = shownFrom(n);
  const notes = await listNotes({ category: folder.category, folderId: folder.id }, shown + 1);

  return (
    <>
      <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft">
        <div className="flex items-start gap-3">
          <FolderIcon aria-hidden className="mt-1 size-5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-snug font-semibold wrap-anywhere">{folder.name}</h2>
            <p className="text-sm text-muted-foreground">
              <Link
                href={`/notes/subject/${folder.category}`}
                className="inline-block py-1 underline underline-offset-4"
              >
                {findCategory(folder.category)?.label}
              </Link>{" "}
              · {countNotes(folder.notes)}
            </p>
          </div>
          <FolderActions key={folder.name} folder={folder} />
        </div>
        <Link
          href={`/notes/new?subject=${folder.category}&folder=${folder.id}`}
          className={buttonVariants({ size: "lg", className: "self-start" })}
        >
          New note
        </Link>
      </section>
      {notes.length > 0 ? (
        <section
          aria-label="Notes in this folder"
          className="rounded-3xl bg-card px-5 py-2 shadow-soft"
        >
          <NoteList notes={notes} shown={shown} path={`/notes/folder/${folder.id}`} />
        </section>
      ) : (
        <p className="text-muted-foreground">
          This folder is empty. To move a note here, open it, tap Edit and choose this folder.
        </p>
      )}
    </>
  );
}
