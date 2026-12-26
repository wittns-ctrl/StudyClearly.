import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { FormError } from "@/components/form-message";
import { BandPage, LoadingCard } from "@/components/page-band";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireUser } from "@/lib/account";
import { findClass } from "@/lib/classes";
import { clearAfterSubmit } from "@/lib/clear-form";
import { readCode } from "@/lib/group";
import { JoinClassForm } from "../class-forms";

export const metadata: Metadata = { title: "Join a class", referrer: "no-referrer" };

export default function JoinClassPage({ searchParams }: PageProps<"/classes/join">) {
  return (
    <BandPage title="Join a class" width="max-w-xl">
      <Suspense fallback={<LoadingCard />}>
        <Join searchParams={searchParams} />
      </Suspense>
    </BandPage>
  );
}

/** First the code, then whose class it is, so that nobody joins the wrong one. */
async function Join({ searchParams }: Pick<PageProps<"/classes/join">, "searchParams">) {
  await requireUser();
  const typed = String((await searchParams).code ?? "").slice(0, 20);
  const code = readCode(typed);
  const found = code ? await findClass(code) : null;
  if (!code || !found) {
    return (
      <section className="rounded-3xl bg-card p-5 shadow-soft">
        <Form action="/classes/join" onSubmit={clearAfterSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="class-code">Code from your teacher</Label>
            <Input
              id="class-code"
              name="code"
              maxLength={20}
              placeholder="ABCD-2345"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          </div>
          <FormError>
            {typed && "This code does not work. Check it, or ask your teacher for a new one."}
          </FormError>
          <SubmitButton>Next</SubmitButton>
        </Form>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-5 rounded-3xl bg-card p-5 shadow-soft">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold wrap-anywhere">{found.name}</h2>
        <p className="wrap-anywhere text-muted-foreground">
          {found.teacher}, {found.school}
        </p>
        <p className="text-sm">
          Is this not your teacher?{" "}
          <Link href="/classes/join" className="underline underline-offset-4">
            Use another code
          </Link>
        </p>
      </div>
      <JoinClassForm key={code} code={code} />
    </section>
  );
}
