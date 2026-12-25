import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function GroupNotFound() {
  return (
    <main className="mx-4 my-8 flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-soft sm:mx-auto sm:w-full sm:max-w-lg">
      <h2 className="text-xl font-semibold">This is not here</h2>
      <p className="text-muted-foreground">
        It may have been removed, or you are not in this group any more.
      </p>
      <Link href="/groups" className={buttonVariants({ size: "lg" })}>
        Go to my groups
      </Link>
    </main>
  );
}
