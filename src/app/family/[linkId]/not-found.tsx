import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function ChildNotFound() {
  return (
    <main className="mx-4 my-8 flex flex-col items-start gap-4 rounded-3xl bg-card p-6 shadow-soft sm:mx-auto sm:w-full sm:max-w-lg">
      <h2 className="text-xl font-semibold">This is not here</h2>
      <p className="text-muted-foreground">
        This connection has ended. To connect again, ask your child for a new code.
      </p>
      <Link href="/family" className={buttonVariants({ size: "lg" })}>
        Go to Family
      </Link>
    </main>
  );
}
