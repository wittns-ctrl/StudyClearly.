# Sage AI

Sage AI is a study website that shapes AI answers to each learner's level and learning style, so the first answer is usable without rephrasing. It is for learners everywhere, at any education level, with Rwanda as the first test market.

> **Status:** early development. Accounts, onboarding, settings, daily limits, subjects and saved chats are built. Google Gemini or Mistral writes the answers, with quick fixes and trusted links. Past chats can be searched, reopened, renamed and deleted, and answers marked as usable. Code from answers opens in a code canvas that runs Python, JavaScript and HTML/CSS in the browser, with "Explain my error". Answers can include graphs of functions, flowcharts, mind maps and timelines. Plus and Pro plans are paid by card through Flutterwave. File upload is next.

## Features

- **Answers that fit the learner:** an optional education level and one or two learning styles (step by step, with examples, short summary, everyday comparisons), adjustable for a single chat.
- **All subjects:** Mathematics; Sciences; Languages; Humanities and History; Computer Science and Programming; plus a General mode.
- **Direct answers:** short by default, in the language of the question, with properly rendered formulas and code.
- **Quick fixes:** Simpler, Shorter, More detail and Give an example under every answer.
- **Trusted links:** 1 to 3 per answer, chosen only from a list kept by the team.
- **Learning feed:** past chats that can be searched, reopened, renamed or deleted.
- **Code canvas:** write and run Python, JavaScript and HTML/CSS in the browser.
- **Feedback:** learners mark whether each answer was usable.
- **Diagrams and graphs:** graphs of functions, flowcharts, mind maps and timelines, drawn in the browser.
- **File upload:** ask about a photo, PDF or Word file (in progress).

### Plans

| Plan  | Price      | Questions                       |
| ----- | ---------- | ------------------------------- |
| Guest | Free       | 3 in total                      |
| Free  | $0         | 15 a day                        |
| Plus  | $3 a month | 50 a day                        |
| Pro   | $5 a month | Unlimited (fair use: 100 a day) |

Quick fixes and Explain my error do not count towards the limit; every plan gets 60 of them a day. Paid plans are paid by card in US dollars through Flutterwave and renew monthly until cancelled.

## Stack

| Area                   | Choice                                   |
| ---------------------- | ---------------------------------------- |
| App                    | Next.js, React, TypeScript, Tailwind CSS |
| Components             | shadcn/ui                                |
| Auth, database, search | Supabase (Postgres)                      |
| AI                     | Mistral or Gemini, from the server only  |
| Payments               | Flutterwave                              |

The interface is designed mobile-first, for screens from 360 px wide and slow connections.

## Getting started

You need Node.js, npm and a Supabase project.

1. Create `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   # Server only. Never share these or give them a NEXT_PUBLIC_ name.
   SUPABASE_SECRET_KEY=...
   # "gemini" or "mistral" (the default). Only the chosen one needs a key.
   # Google's terms do not allow Gemini on a site under-18s are likely to use.
   AI_PROVIDER=gemini
   GEMINI_API_KEY=...
   MISTRAL_API_KEY=...
   # Any long random text, for example from: openssl rand -hex 32
   GUEST_HASH_SECRET=...
   # The site's public address. Optional locally; required when deployed.
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   # Payments (optional locally; without them the Plans page says paid plans are coming soon).
   # From Flutterwave's dashboard, Settings > API keys and Webhooks. Server only.
   FLUTTERWAVE_SECRET_KEY=...
   FLUTTERWAVE_WEBHOOK_HASH=...
   # Printed by: node --env-file=.env.local scripts/create-flutterwave-plans.mjs
   FLUTTERWAVE_PLUS_PLAN_ID=...
   FLUTTERWAVE_PRO_PLAN_ID=...
   ```

2. Apply the migrations in `supabase/migrations` to your project:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push
   ```

3. In the Supabase dashboard, under Authentication > URL Configuration, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/**` to the redirect URLs.

4. Start the app:

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

### Auth emails

Supabase's built-in email is only for testing: it has a very low sending limit. Connect an SMTP provider in the dashboard before inviting testers. Then paste `supabase/templates/confirm-signup.html` and `reset-password.html` into the matching email templates, so the links work on any device. With the default templates, a reset link works only in the browser that asked for it.

| Command            | Purpose                                                       |
| ------------------ | ------------------------------------------------------------- |
| `npm run dev`      | Start the development server                                  |
| `npm run build`    | Build for production                                          |
| `npm start`        | Serve the production build                                    |
| `npm run lint`     | Run ESLint                                                    |
| `npx tsc --noEmit` | Check types (run `npm run dev` or `npm run build` once first) |

Keep secrets in `.env.local`, and never commit `.env` files.

## Documentation

- [`docs/project.md`](docs/project.md): the full project document. Part 5 is the final scope for version 1 and overrides Parts 2 to 4.
- [`CLAUDE.md`](CLAUDE.md): technical guidance and constraints for working in this repository.
