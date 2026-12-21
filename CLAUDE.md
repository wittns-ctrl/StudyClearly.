# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev        # dev server on http://localhost:3000
npm run build
npm run lint       # eslint over the whole repo; `npx eslint <path>` for one file
npx tsc --noEmit   # type check (relies on route types generated in .next by dev/build)
```

No test runner is set up yet.

## State of the repo

The product is **Sage AI** (the repo and package are named `studyclearly`): a study website that shapes AI answers to each learner's level and style so the first answer is usable. Units 1 (accounts and onboarding) and 2 (chat and subjects) are built. Questions get a placeholder reply, which is never saved, until the answer engine (Unit 3) exists.

- `src/lib/account.ts`: `getUser`, `requireUser`, `getProfile`, `savePreferences`. Every server action must check the user itself; `src/proxy.ts` only refreshes the session.
- `src/lib/chats.ts`: reads and writes `chats` and `messages`. Level and styles are copied into a chat when it starts; the Adjust button changes only that copy. RLS lets users add only `user` messages, so Unit 3 needs a server-side way to save answers.
- Guest chats are deliberately not saved: they live in `src/app/guest-chat.tsx` state, with level and styles in `localStorage`.
- Categories are listed in `src/lib/categories.ts`. The ids are stored with chats, so never rename one.
- All Supabase access is on the server, through `createClient()` in `src/lib/supabase/server.ts`.
- Schema changes go in new files in `supabase/migrations`, with RLS on every table. Supabase grants new tables and functions to `anon` and `authenticated` by default, so revoke first and grant only what is needed. User data should reference `auth.users` with `on delete cascade`, which is how `delete_account()` removes it.
- Pages stay mounted when hidden, so use `useId` for form field ids. `<form action>` resets radio buttons and checkboxes; see `src/app/settings/preferences-form.tsx`.

**Before Unit 3 goes live**, guest questions need two more server-side daily limits, because clearing cookies resets the 3-question limit: one per network (about 30, storing only a keyed hash of the IP address, deleted after a day) and one for all guests combined. The hashed IP address must be mentioned in the privacy notice.

## Stack

These choices are confirmed. Mistral and Flutterwave are not integrated yet.

- **App:** Next.js, with shadcn/ui for components.
- **Backend:** Supabase for auth, Postgres and search (including searching past chats).
- **AI:** Mistral, called only from server routes. The browser never calls Mistral or sees its key.
- **Payments:** Flutterwave.

Never commit `.env` files. `.gitignore` already excludes `.env*`; do not force-add them.

## Next.js setup

Next 16 App Router, React 19, Tailwind 4, TypeScript strict, `@/*` → `src/*`. `next.config.ts` has non-default settings that affect how code is written:

- `cacheComponents: true`: data fetching is dynamic by default and caching is opt-in through `use cache`. Uncached or request-time data (cookies, headers, params) must sit under `<Suspense>` or the route errors as blocking. Do not export `runtime` from a segment. Routes stay mounted but hidden (React `<Activity>`) on client navigation, so component state persists and effects are cleaned up and re-run.
- `partialPrefetching: true`: links prefetch only a per-route App Shell; use `<Link prefetch={true}>` to fetch more.
- Tailwind runs through a Turbopack loader rule (`@tailwindcss/turbopack`), not PostCSS. There is no `postcss.config` or `tailwind.config`; theme tokens live in `@theme` in `src/app/globals.css`.

Build errors about blocking or prerendering have matching pages in `node_modules/next/dist/docs/messages/`.

## Product spec

`docs/project.md` is the spec (a Markdown conversion of the `.docx` beside it). It is chronological and contradicts itself: **Part 5 (final scope for version 1) overrides Parts 2 to 4**. Ignore these superseded ideas from earlier parts: REB syllabus, S1 to S6 class levels, Maths and Physics only, chips asked in every chat, no accounts. Decisions in earlier parts that Part 5 does not change still hold, such as the choice of Mistral. Where the spec leaves the stack open, such as the payment provider, the Stack section above is the decision.

Constraints that cut across features:

- **Limits:** guests 3 questions, Free 15 a day, Pro unlimited, enforced on the server. Quick-fix taps (Simpler, Shorter, More detail, Give an example) do not count.
- **Preferences:** optional education level plus one or two learning styles, set in skippable onboarding after first log-in and editable in Settings. The Adjust button overrides them for one chat only. Stored in the account when signed in, in the browser for guests.
- **Answers:** direct explanations, not questions back; short by default; in the language of the question; formulas and code must render properly. Each has 1 to 3 links chosen only from the team's trusted list for that category, never generated by the model.
- **AI:** Models are routed by category and difficulty, with a fallback on failure or rate limit. Subjects, prompts and the provider must be changeable without rewriting code (NFR-10).
- **Code canvas:** student code (Python, JavaScript, HTML/CSS) runs in the browser, never on the server.
- **Privacy:** auth goes through Supabase; store only email, hashed password, and optional level and styles as personal data; never card numbers. Users can delete their account and all chats.
- **Mobile-first:** must work at 360 px and on slow connections; answers start within 3 seconds.

Build order: accounts and onboarding → chat and subjects → answer engine → learning feed (with feedback and metrics alongside) → code canvas → freemium and payments. File upload and diagrams are version 1.1.

Still undecided: Pro price, trusted link lists, exact Mistral models and limits. Ask rather than assume.
