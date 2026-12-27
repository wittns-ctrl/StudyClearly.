# Sage

Sage is a study website that shapes AI answers to each learner's level and learning style, so the first answer is usable without rephrasing. It is for learners everywhere, at any education level, with Rwanda as the first test market.

> **Status:** early development. Accounts, onboarding, settings, daily limits, subjects and saved chats are built. Google Gemini writes the answers, with quick fixes and trusted links. Past chats can be searched, reopened, renamed and deleted, and answers marked as usable. Code from answers opens in a code canvas that runs Python, JavaScript and HTML/CSS in the browser, with "Explain my error". Answers can include graphs of functions, flowcharts, mind maps and timelines. Plus and Pro plans are paid by card through Dodo Payments. Signed-in learners can ask about a photo, PDF or Word file.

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
- **File upload:** ask about a photo, PDF or Word file (up to 10 MB). Files are deleted once answered.

### Plans

| Plan  | Price      | Questions                       |
| ----- | ---------- | ------------------------------- |
| Guest | Free       | 3 in total                      |
| Free  | $0         | 15 a day                        |
| Plus  | $3 a month | 50 a day                        |
| Pro   | $5 a month | Unlimited (fair use: 100 a day) |

Quick fixes and Explain my error do not count towards the limit; every plan gets 60 of them a day. Paid plans are paid in US dollars, tax included, through Dodo Payments and renew monthly until cancelled.

## Stack

| Area                   | Choice                                   |
| ---------------------- | ---------------------------------------- |
| App                    | Next.js, React, TypeScript, Tailwind CSS |
| Components             | shadcn/ui                                |
| Auth, database, search | Supabase (Postgres)                      |
| AI                     | Google Gemini, from the server only      |
| Payments               | Dodo Payments                            |

The interface is designed mobile-first, for screens from 360 px wide and slow connections.

## Getting started

You need Node.js, npm and a Supabase project.

1. Create `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   # Server only. Never share these or give them a NEXT_PUBLIC_ name.
   SUPABASE_SECRET_KEY=...
   # Google's terms do not allow Gemini on a site under-18s are likely to use.
   GEMINI_API_KEY=...
   # Any long random text, for example from: openssl rand -hex 32
   GUEST_HASH_SECRET=...
   # The site's public address. Optional locally; required when deployed.
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   # Payments (optional locally; without them the Plans page says paid plans are coming soon).
   # From Dodo Payments' dashboard, under Developer. Server only. Test keys start with dodo_test_.
   DODO_PAYMENTS_API_KEY=...
   # The webhook's signing key. Required with a live key; optional in test mode.
   DODO_PAYMENTS_WEBHOOK_KEY=...
   # Emails to the safety team. Without these, `npm run dev` prints the link in the terminal instead.
   SMTP_URL=smtps://<user>:<password>@<host>:465
   MAIL_FROM=Sage <hello@your-site.com>
   # Opens study groups, and is shown to learners who report something. Check the number first.
   # Read while building, so build again after a change.
   CHILD_HELPLINE=<name>, <number>
   # Printed by: node --env-file=.env.local scripts/create-dodo-products.mjs
   DODO_PLUS_PRODUCT_ID=...
   DODO_PRO_PRODUCT_ID=...
   # Shown on the site for support and refunds.
   NEXT_PUBLIC_SUPPORT_EMAIL=...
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

### Continue with Google

In Google Cloud, create an OAuth client of type Web application with the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. Turn on Google in the Supabase dashboard under Authentication > Sign In / Providers, and paste in the client ID and secret. Until then, the button asks people to use their email. Publish the Google app before launch, or only its test users can log in.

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

## Phone app

`mobile/` is the Android and iPhone app, made with React Native (Expo). It shows the live website, so it always looks and works the same.

1. Install its packages: `cd mobile && npx npm@11 install`.
2. In Supabase, add `sage://auth/callback` under Authentication → URL Configuration → Redirect URLs, for "Continue with Google".
3. Make the Android app. This needs Java and the Android SDK, with `ANDROID_HOME` set:

   ```bash
   npx expo prebuild --platform android
   cd android && ./gradlew :app:assembleRelease
   ```

   The file is `android/app/build/outputs/apk/release/app-release.apk`. It is signed with a test key, which is enough to try it on a phone but not for Google Play.

4. An iPhone app can be made only on a Mac, or with Expo's online build service, and needs an Apple Developer account.

The address of the website is `SITE_URL` in `mobile/src/links.ts`. To try the app with a copy on your computer, set `EXPO_PUBLIC_SITE_URL` while building.

## Desktop app

`desktop/` is the app for Fedora, Ubuntu and Windows, made with Electron. It shows the live website in a window of its own.

GitHub makes the installers each time `desktop/` changes: open Actions → Desktop app → the newest run → Artifacts.

| System  | File                        | How to install                                    |
| ------- | --------------------------- | ------------------------------------------------- |
| Fedora  | `Sage-<version>-x86_64.rpm` | `sudo dnf install ./Sage-<version>-x86_64.rpm`    |
| Ubuntu  | `Sage-<version>-amd64.deb`  | `sudo apt install ./Sage-<version>-amd64.deb`     |
| Windows | `Sage-Setup-<version>.exe`  | Open it. Windows warns, because it is not signed. |

To make them yourself: `cd desktop && npx npm@11 install`, then `npm run linux` (needs `rpm-build`) or, on Windows, `npm run windows`. `npm start` opens the app without installing it.

## Publish the apps

The landing page links to the newest release on GitHub, so the files there need exactly these names (`src/lib/apps.ts`): `Sage-Android.apk`, `Sage-Windows.exe`, `Sage-Ubuntu.deb` and `Sage-Fedora.rpm`.

1. Make all four files, as described above. Every release needs all of them, because the page always uses the newest one.
2. Sign the Android file with the team's own key, never the test key, which anyone can get: `apksigner sign --ks <key file> --out Sage-Android.apk app-release.apk`. Keep the key and its password outside this project, with a copy somewhere safe. Without that key, nobody can update an installed app. Check first that the files hold no private details: `grep -rlaF "$HOME"` in the unpacked app finds folder names from your computer.
3. Make the release: `gh release create v<version> Sage-Android.apk Sage-Windows.exe Sage-Ubuntu.deb Sage-Fedora.rpm`.
4. If the sizes changed, correct them in `src/lib/apps.ts`.

## Documentation

- [`docs/project.md`](docs/project.md): the full project document. Part 5 is the final scope for version 1 and overrides Parts 2 to 4.
- [`CLAUDE.md`](CLAUDE.md): technical guidance and constraints for working in this repository.
