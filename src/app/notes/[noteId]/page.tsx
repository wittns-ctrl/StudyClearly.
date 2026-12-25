import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingCard, PageBand } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { getNote, getShelf } from "@/lib/notes";
import { NoteView } from "./note-view";

export const metadata: Metadata = { title: "Note" };

export default function NotePage({ params }: PageProps<"/notes/[noteId]">) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense
        fallback={
          <PageBand compact>
            <LoadingCard />
          </PageBand>
        }
      >
        <OneNote params={params} />
      </Suspense>
    </main>
  );
}

async function OneNote({ params }: Pick<PageProps<"/notes/[noteId]">, "params">) {
  await requireUser();
  const [note, { folders }] = await Promise.all([getNote((await params).noteId), getShelf()]);
  if (!note) notFound();
  return <NoteView key={note.id} note={note} folders={folders} />;
}
