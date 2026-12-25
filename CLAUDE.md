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

The product is **Sage** (the repo and package are named `studyclearly`): a study website that shapes AI answers to each learner's level and style so the first answer is usable. Units 1 (accounts and onboarding), 2 (chat and subjects), 3 (answer engine), 4 (learning feed, with answer feedback), 5 (plans and payments), 6 (code canvas), 7 (diagrams) and 8 (file upload) are built.

- `src/lib/account.ts`: `getUser`, `requireUser`, `getProfile`, `savePreferences`. Every server action must check the user itself; `src/proxy.ts` only refreshes the session.
- Log-in is by email and password or "Continue with Google" (`continueWithGoogle` in `src/app/auth/actions.ts`, ending at `/auth/callback`). Supabase links a Google log-in to an existing account with the same confirmed email. Google's name and photo end up in Supabase's auth tables; never use or show them. The rules for new passwords are in `src/lib/password.ts`, used by both `PasswordField` and the server; log-in does not check them, so older passwords still work. One inbox has one account: `claim_inbox()`, a trigger on `auth.users`, treats Gmail dots and `+` endings as the same address, and only confirmed accounts hold an inbox. Sign-up says openly when an account exists.
- Access roles: guest (`anon`, no tables at all), learner (`authenticated`, own rows only through RLS) and the server (`service_role`). There is no admin role in the app; the team works in the Supabase dashboard.
- `src/lib/chats.ts`: reads and writes `chats` and `messages`. Level and styles are copied into a chat when it starts; the Adjust button changes only that copy. RLS lets users add only `user` messages.
- `src/app/api/answer/route.ts` writes and streams every answer. `src/lib/ai/settings.ts` holds the models, limits, routing rules and prompts; `AI_PROVIDER` picks the provider: `src/lib/ai/gemini.ts` and `src/lib/ai/mistral.ts` each hold one provider's API, on top of `provider.ts`. `race.ts` starts a second attempt beside a slow one, for screening and for answers.
- Answers are counted and saved through database functions that need the secret key (`src/lib/answers.ts`). `createAdminClient()` bypasses RLS, so check ownership before using it.
- Refused questions must never reach a chat model, including as history. One exception: with Gemini, the answer is written while the question is screened, because the same models do both jobs. It must stay hidden until the screening passes, and be dropped if screening fails. Anything a guest's browser sends, including earlier answers, is untrusted.
- A chat answers only questions about its chosen subject; General answers any. `SUBJECT_SCOPES` in `settings.ts` says what each subject covers. The model first sorts the question on a hidden `[[SUBJECT: ...]]` line, which `Reply` in `answer.ts` removes and enforces.
- `/chats` lists, searches (`search_chats()`), renames and deletes past chats, ordered by `last_used_at`, which a trigger updates on each question. "Was this usable?" marks go in `answer_feedback`; the team reads totals from the `answer_metrics` view in the Supabase dashboard, which website users cannot query.
- The code canvas (`src/components/canvas/`) runs learners' code only in their browser, inside `public/canvas/sandbox.html`, framed with `sandbox="allow-scripts"` and never `allow-same-origin`. Python is Pyodide, copied into `public/pyodide/<version>` by `scripts/copy-pyodide.mjs` before dev and build, so it is served from our own site. "Explain my error" saves a user message of kind `code_error` through `add_code_error()`; it is counted as a quick fix and left out of `answer_metrics`.
- Plans are Free, Plus ($3 a month) and Pro ($5, sold as unlimited with a fair-use cap). Prices and daily limits live in `src/lib/plans.ts`; the Dodo products made by `scripts/create-dodo-products.mjs` must charge the same amounts. `getPlan()` in `src/lib/subscriptions.ts` gives a user's plan, and `beginAnswer` enforces its limit.
- Payments: Dodo Payments, the legal seller (it handles sales tax), on its hosted page, in USD with tax included. Dodo's subscription is the source of truth: `syncSubscription()` (`src/lib/payments.ts`) reads it from Dodo's API and copies plan, end date and renewal into `subscriptions`. The return link (`/plans/return`) and the signed webhook (`/api/dodo/webhook`) only say which subscription to read, so forged or repeated calls change nothing. The account is known from `metadata.user_id`, set at checkout. Plus to Pro uses Dodo's change-plan with a payment link, so the learner pays before the plan changes; this needs "Collect Plan Change Payments by Payment Link" on in Dodo's settings. Pro to Plus waits until Pro ends. An account keeps one subscription; a second one is ended. A subscription cancelled at Dodo ends the plan at once, so to refund someone, refund the payment and cancel the subscription in Dodo's dashboard. Account deletion ends the subscription first. The key's prefix (`dodo_test_` or `dodo_live_`) picks the mode; `DODO_API_URL` can point at a fake server for tests. The team reads plans from the `plan_status` view.
- Diagrams: answers may hold a ```graph block (JSON with formulas in x) or a ```mermaid block, drawn in the browser by `CodeBlock` in `answer-text.tsx` once the answer has finished arriving. Formulas are parsed by `src/lib/function-graph.ts` and never run as code. Mermaid loads only when needed, uses `securityLevel: "stricter"`, accepts only the types in `ALLOWED_TYPES`, and its SVG is shown as an `<img>` data URL so it cannot run scripts. Timelines are drawn as an HTML list (`timeline-list.tsx`) to fit phones. The prompt rules are in `BASE_PROMPT`.
- File upload (signed-in only): the browser shrinks photos (`src/components/chat/upload-file.ts`), gets a one-time signed URL from `prepareFileUpload()`, and sends the file straight to the private `uploads` bucket; this signed URL is the only browser-to-Supabase traffic. `askInChat`/`startChat` first read it with `checkUpload()`, so a question is never saved with an unreadable file, then attach it with `attach_upload()`. The answer route reads it (`readAttachment()` checks the real type from its bytes, caps PDFs at 20 pages, turns Word files into text), screens it, and deletes it once the answer is saved; only the name stays on the message. Unused files are removed after an hour by `removeExpired()` (run on each new upload), and `deleteUserUploads()` runs before account deletion. Photos and PDFs go to `MODELS.files` and are screened with `moderateFiles`.
- Design: forest green on cream by default, in `src/app/globals.css` (`brand`, `brand-soft` and `brand-text` colours, `shadow-soft`; use `brand-text` for words on light surfaces, because `brand` is too light to read). Learners can pick another colour theme in Settings or with `ThemeButton` in the sidebar and top bar (`src/lib/themes.ts`, `src/components/theme.tsx`; kept in `localStorage` and applied by a script in `<head>`), so never write a fixed green in shared or signed-in parts, and tint green pictures with `filter-(--scenery-filter)`. The visitor home page is always Forest. A new light theme must match the brightness of Forest's colours. The site is light, even on devices set to dark, unless the learner picks the Dark theme, so never write a fixed white, black or light colour in shared or signed-in parts; use the theme's colours, or a `dark:` class. Mermaid diagrams and HTML previews keep a white background in Dark. Do not add dark bands to the light themes. The scrollbar is styled at the end of `globals.css`. Pages open with `PageBand` (`BandPage` adds the overlapping cards), misty mountains that fade into the cream, or `compact` in chats. Log-in, sign-up and onboarding use `ForestPage`. Terms, privacy, refunds and contact share `src/components/info-page.tsx`; the "In short" summaries must stay true to the sections below them. `FloatingBar` is the top bar everywhere. `Em` (slanted words), `PILL` and `Arrow` in `src/components/accents.tsx` carry the home page's style. Signed-in learners get `Sidebar` from 1024 px (with recent chats; it shrinks to icons, remembered in the `sidebar` cookie, and its contents react through `group-data-shrunk/sidebar:` classes) and `SiteHeader` below that; guests always get `SiteHeader`. The signed-in home page puts its subject row, example questions and study tools (`src/app/home-panels.tsx`) under the question box; its code canvas has no chat yet, so "Explain my error" there fills the question box instead of saving a `code_error`. `ChatStart` lays out the signed-in home page and swaps to the chat once a question is sent, keeping the question box mounted; `guest-chat.tsx` does the same for visitors. Content sits in `rounded-3xl bg-card shadow-soft` cards. `CategoryTile` holds each subject's icon and colour; the logo is `src/components/logo.tsx`, with the same drawing in `src/app/icon.svg` and `apple-icon.png`. Do not use `useId` for SVG ids in server components: hidden pages share them.
- Visitor home page: `src/app/welcome.tsx`, with its own top bar (`SiteHeader` hides itself on `/` for guests). `WindScene` (`src/components/scenery`) shows a still picture from `public/scenery` and draws it moving with WebGL (in the hero only the `fir-trees` layer moves, in front of the still `misty-mountains`): only while on screen, not for people who ask for less motion, and not on slow devices. "Pause wind" stops every scene. In the footer, `word="Sage"` makes `WindScene` use `water-shader.ts` instead: it floods `valley-pass.webp` up into its U, with the word as floating glass and leaves drifting past; its shoreline is fitted to that picture. Pausing, reduced motion and slow devices leave that scene still rather than hiding it. `fir-trees-sway.png` marks the trees (red is how far each point sways, green is its rhythm), so it must be remade with `fir-trees.webp`. The pictures are our own Blender renders. Next caches resized pictures by name, so give a changed picture a new name. Claim nothing untrue there: no made-up awards, reviews or numbers.
- Guest chats are deliberately not saved: they live in `src/app/guest-chat.tsx` state, with level and styles in `localStorage`.
- Categories are listed in `src/lib/categories.ts`. The ids are stored with chats, so never rename one.
- The approved trusted links are in `src/lib/trusted-links.ts`. Ask before adding or changing one.
- All Supabase access is on the server, through `createClient()` in `src/lib/supabase/server.ts`.
- Schema changes go in new files in `supabase/migrations`, with RLS on every table. Supabase grants new tables and functions to `anon` and `authenticated` by default, so revoke first and grant only what is needed. User data should reference `auth.users` with `on delete cascade`, which is how `delete_account()` removes it.
- Anything that loses work, ends the session or changes what a card is charged asks first, with `ConfirmDialog` (`src/components/confirm-dialog.tsx`). Say what is lost and what is kept.
- Every button must show a response at once: the database is in eu-west-1, often 0.5 to 1 s away from learners. State set inside a `<form action>` stays hidden until the server replies, so use `useOptimistic` there, or `onSubmit` (see `src/app/chats/chat-actions.tsx`).
- Pages stay mounted when hidden, so use `useId` for form field ids. `<form action>` resets radio buttons and checkboxes; see `src/app/settings/preferences-form.tsx`.

**Before launch:** publish the Google sign-in app in Google Cloud, and add the live site to Supabase's redirect URLs; host the site first, because Dodo reviews the live website; then add the Dodo live key, live product ids and webhook key, set the webhook URL to `<site>/api/dodo/webhook`, and set `NEXT_PUBLIC_SUPPORT_EMAIL`. Do not launch to students with `AI_PROVIDER=gemini` unless Google permits it in writing. The guest network limit trusts the `x-forwarded-for` header (`src/lib/guest.ts`), so check that the chosen host sets it itself. The team must review the draft `/privacy`, `/terms` and `/refunds` pages, and update `/privacy` whenever stored data changes.

## Stack

These choices are confirmed.

- **App:** Next.js, with shadcn/ui for components.
- **Backend:** Supabase for auth, Postgres and search (including searching past chats).
- **AI:** Google Gemini, called only from server routes. The browser never calls it or sees its key. The team switched from Mistral to Gemini in December 2026; `src/lib/ai/mistral.ts` is kept only as an unused alternative (`AI_PROVIDER=mistral`), so do not plan or test around Mistral.
  - Gemini: `gemini-3.5-flash-lite` for everything (backup: `gemini-3.1-flash-lite`), including screening user input (Gemini has no moderation service). `gemini-3.8-flash` is stronger for complex answers but was overloaded on the free tier in December 2026. Google's terms forbid it in a service that under-18s are likely to use.
  - Keep model names in `settings.ts`. Free tiers rate-limit; handle 429 errors with a friendly message asking the user to retry, and never show the raw error.
- **Payments:** Dodo Payments (merchant of record), in USD. It replaced Flutterwave in December 2026, before any payment was taken. No mobile money.

Never commit `.env` files. `.gitignore` already excludes `.env*`; do not force-add them.

## Next.js setup

Next 16 App Router, React 19, Tailwind 4, TypeScript strict, `@/*` → `src/*`. `next.config.ts` has non-default settings that affect how code is written:

- `cacheComponents: true`: data fetching is dynamic by default and caching is opt-in through `use cache`. Uncached or request-time data (cookies, headers, params) must sit under `<Suspense>` or the route errors as blocking. Do not export `runtime` from a segment. Routes stay mounted but hidden (React `<Activity>`) on client navigation, so component state persists and effects are cleaned up and re-run.
- `partialPrefetching: true`: links prefetch only a per-route App Shell; use `<Link prefetch={true}>` to fetch more.
- Tailwind runs through a Turbopack loader rule (`@tailwindcss/turbopack`), not PostCSS. There is no `postcss.config` or `tailwind.config`; theme tokens live in `@theme` in `src/app/globals.css`.

Build errors about blocking or prerendering have matching pages in `node_modules/next/dist/docs/messages/`.

## Product spec

`docs/project.md` is the spec (a Markdown conversion of the `.docx` beside it). It is chronological and contradicts itself: **Part 5 (final scope for version 1) overrides Parts 2 to 4**. Ignore these superseded ideas from earlier parts: REB syllabus, S1 to S6 class levels, Maths and Physics only, chips asked in every chat, no accounts. Decisions in earlier parts that Part 5 does not change still hold, except the choice of Mistral: the team now uses Gemini. Where the spec leaves the stack open, such as the payment provider, the Stack section above is the decision.

Constraints that cut across features:

- **Limits:** guests 3 questions, Free 15 a day, Plus 50 a day, Pro unlimited (fair-use cap 100 a day), enforced on the server. Quick-fix taps (Simpler, Shorter, More detail, Give an example) and Explain my error do not count; they have their own limit of 60 a day.
- **Preferences:** optional education level plus one or two learning styles, set in skippable onboarding after first log-in and editable in Settings. The Adjust button overrides them for one chat only. Stored in the account when signed in, in the browser for guests.
- **Answers:** direct explanations, not questions back; short by default; in the language of the question; formulas and code must render properly. Each has 1 to 3 links chosen only from the team's trusted list for that category, never generated by the model.
- **AI:** Models are routed by category and difficulty, with a fallback on failure or rate limit. Subjects, prompts and the provider must be changeable without rewriting code (NFR-10).
- **Code canvas:** student code (Python, JavaScript, HTML/CSS) runs in the browser, never on the server.
- **Privacy:** auth goes through Supabase; store only email, hashed password, and optional level and styles as personal data; never card numbers. Users can delete their account and all chats.
- **Mobile-first:** must work at 360 px and on slow connections; answers start within 3 seconds.

Build order: accounts and onboarding → chat and subjects → answer engine → learning feed (with feedback and metrics alongside) → code canvas → freemium and payments → diagrams → file upload. There is no later version: everything ships before launch.

Prices were decided by the team: Plus $3 and Pro $5 a month. Ask before changing them.
