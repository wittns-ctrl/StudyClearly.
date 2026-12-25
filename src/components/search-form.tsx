"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";

/** Searches chats or notes, showing that it is busy straight away. */
export function SearchForm({
  path,
  label,
  query,
}: {
  /** The page that shows what was found, for "q" in its address. */
  path: string;
  label: string;
  query: string;
}) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState(query);
  const [shownQuery, setShownQuery] = useState(query);
  const [isSearching, startSearch] = useTransition();

  // Follow the address when it changes elsewhere, such as "Show all chats".
  if (query !== shownQuery) {
    setShownQuery(query);
    setText(query);
  }

  function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = text.trim();
    startSearch(() => router.push(q ? `${path}?${new URLSearchParams({ q })}` : path));
  }

  return (
    <form role="search" action={path} onSubmit={search} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <Input
          id={id}
          name="q"
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={label}
          maxLength={MAX_QUESTION_LENGTH}
          className="h-11 text-base"
        />
        <Button type="submit" size="lg" disabled={isSearching}>
          {isSearching ? "Searching…" : "Search"}
        </Button>
      </div>
      {isSearching && (
        <p role="status" className="animate-pulse text-sm text-muted-foreground">
          Searching…
        </p>
      )}
    </form>
  );
}
