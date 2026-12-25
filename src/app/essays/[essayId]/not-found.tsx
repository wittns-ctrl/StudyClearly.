import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function EssayNotFound() {
  return (
    <div className="mx-4 my-8 flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-soft sm:mx-auto sm:w-full sm:max-w-lg">
      <h2 className="text-xl font-semibold">Essay not found</h2>
      <p className="text-muted-foreground">It may have been deleted, or the link is wrong.</p>
      <Link href="/essays" className={buttonVariants({ size: "lg" })}>
        Go to my essays
      </Link>
    </div>
  );
}
