import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function ClassNotFound() {
  return (
    <main className="mx-4 my-8 flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-soft sm:mx-auto sm:w-full sm:max-w-lg">
      <h2 className="text-xl font-semibold">This is not here</h2>
      <p className="text-muted-foreground">
        It may have been removed, or you are not in this class any more.
      </p>
      <Link href="/classes" className={buttonVariants({ size: "lg" })}>
        Go to my classes
      </Link>
    </main>
  );
}
