import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function ChatNotFound() {
  return (
    <div className="flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-soft mx-4 my-8 sm:mx-auto sm:w-full sm:max-w-lg">
      <h2 className="text-xl font-semibold">Chat not found</h2>
      <p className="text-muted-foreground">It may have been deleted, or the link is wrong.</p>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        Ask a new question
      </Link>
    </div>
  );
}
