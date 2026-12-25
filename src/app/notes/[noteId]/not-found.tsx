import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NoteNotFound() {
  return (
    <div className="mx-4 my-8 flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-soft sm:mx-auto sm:w-full sm:max-w-lg">
      <h2 className="text-xl font-semibold">Note not found</h2>
      <p className="text-muted-foreground">It may have been deleted, or the link is wrong.</p>
      <Link href="/notes" className={buttonVariants({ size: "lg" })}>
        Go to my notes
      </Link>
    </div>
  );
}
