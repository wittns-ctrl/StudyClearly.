import type { Metadata } from "next";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { getShelf } from "@/lib/notes";
import { NewNote } from "./new-note";

export const metadata: Metadata = { title: "New note" };

export default function NewNotePage({ searchParams }: PageProps<"/notes/new">) {
  return (
    <BandPage title="New note">
      <Suspense fallback={<LoadingCard />}>
        <Start searchParams={searchParams} />
      </Suspense>
    </BandPage>
  );
}

async function Start({ searchParams }: Pick<PageProps<"/notes/new">, "searchParams">) {
  await requireUser();
  const [params, { folders }] = await Promise.all([searchParams, getShelf()]);
  const folder = folders.find(({ id }) => String(id) === params.folder);
  const category = folder?.category ?? findCategory(params.subject)?.id ?? "general";
  return (
    <NewNote
      key={`${category} ${folder?.id}`}
      category={category}
      folderId={folder?.id ?? null}
      folders={folders}
    />
  );
}
