"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Searches past chats, showing that it is busy straight away. */
export function SearchForm({ query, maxLength }: { query: string; maxLength: number }) {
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
    startSearch(() => router.push(q ? `/chats?${new URLSearchParams({ q })}` : "/chats"));
  }

  return (
    <form role="search" action="/chats" onSubmit={search} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Search my chats
        </label>
        <Input
          id={id}
          name="q"
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search my chats"
          maxLength={maxLength}
          className="h-11 text-base"
        />
        <Button type="submit" size="lg" disabled={isSearching}>
          {isSearching ? "Searching…" : "Search"}
        </Button>
      </div>
      {isSearching && (
        <p role="status" className="animate-pulse text-sm text-muted-foreground">
          Searching your chats…
        </p>
      )}
    </form>
  );
}
