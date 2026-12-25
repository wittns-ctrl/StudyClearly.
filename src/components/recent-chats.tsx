import Link from "next/link";
import { cache } from "react";
import { CategoryIcon, CategoryTile } from "@/components/category-tile";
import { NavLink } from "@/components/nav-link";
import { findCategory } from "@/lib/categories";
import { listChats } from "@/lib/chats";
import { cn } from "@/lib/utils";

const IN_SIDEBAR = 10;
const ON_HOME = 3;

/** Read once for the sidebar and the home page. Empty if it fails: only an extra on the page. */
const latestChats = cache(async () => {
  try {
    return await listChats(IN_SIDEBAR);
  } catch (error) {
    console.error("Could not load recent chats:", error);
    return [];
  }
});

const ALL_LINK =
  "rounded-md py-1 text-xs font-medium text-brand-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60";

/** The list in the sidebar. */
export async function RecentChats() {
  const chats = await latestChats();
  if (chats.length === 0) return null;
  return (
    <nav aria-labelledby="recent-chats" className="flex min-h-0 flex-col gap-1 border-t pt-3">
      <div className="flex items-center justify-between px-3">
        <h2 id="recent-chats" className="text-xs font-medium text-muted-foreground">
          Recent chats
        </h2>
        <Link href="/chats" className={ALL_LINK}>
          See all<span className="sr-only"> chats</span>
        </Link>
      </div>
      {/* A thinner, paler scroll handle than the page's own. */}
      <ul className="flex flex-col gap-0.5 overflow-y-auto [&::-webkit-scrollbar]:w-2! [&::-webkit-scrollbar-thumb]:border-2! [&::-webkit-scrollbar-thumb]:bg-border!">
        {chats.map(({ id, title, category }) => (
          <li key={id}>
            <NavLink href={`/chat/${id}`}>
              <CategoryIcon
                category={findCategory(category)?.id ?? "general"}
                className="shrink-0"
              />
              <span className="truncate" title={title}>
                {title}
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The last few chats on the home page, for screens without the sidebar. */
export async function RecentChatsCard() {
  const chats = (await latestChats()).slice(0, ON_HOME);
  if (chats.length === 0) return null;
  return (
    <section className="rounded-3xl bg-card p-5 shadow-soft sm:p-6 lg:hidden">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">Continue learning</h2>
        <Link href="/chats" className={cn(ALL_LINK, "-my-2 flex min-h-11 items-center text-sm")}>
          See all<span className="sr-only"> chats</span>
        </Link>
      </div>
      <ul className="mt-2 divide-y">
        {chats.map(({ id, title, category }) => (
          <li key={id} className="py-1 last:pb-0">
            <Link
              href={`/chat/${id}`}
              className="flex min-h-14 items-center gap-3 rounded-xl text-sm outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <CategoryTile category={category} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{title}</span>
                <span className="block text-xs text-muted-foreground">
                  {findCategory(category)?.label}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
