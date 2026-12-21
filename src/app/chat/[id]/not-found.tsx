import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function ChatNotFound() {
  return (
    <div className="flex flex-col items-start gap-4 py-8">
      <h2 className="text-xl font-semibold">Chat not found</h2>
      <p className="text-muted-foreground">It may have been deleted, or the link is wrong.</p>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        Ask a new question
      </Link>
    </div>
  );
}
