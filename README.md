# Daymark

Daymark is a mobile-first habit tracker and monthly planner. It combines a
spreadsheet-style calendar with a live progress dashboard and lightweight game
progression.

## What it does

- Shows the current month in device-local time, grouped into seven-day blocks
  beginning on the first. Leap years and month lengths are calculated by the
  browser's calendar.
- Tracks the starter habits (Wake up early, Gym, Reading / Learning, French
  practice, Day planning, Project work, Social media detox, and Goal journaling)
  plus habits you create. Habits can be renamed, reordered, archived, restored,
  or deleted. A habit's schedule and active dates are versioned so later edits
  do not rewrite previous months.
- Keeps past habit checks editable and locks future habit checks.
- Opens a daily planner from a date heading. Tasks have optional times and can
  be edited, completed, or deleted. Mood and sleep check-ins feed the trends
  chart.
- Calculates monthly goals, completion, weekly progress, per-habit progress,
  rankings, streaks, XP, levels, and badges from your entries. New accounts
  start with empty check-ins, tasks, mood, and sleep.
- Saves locally as you work. When Supabase is configured and you sign in, data
  also syncs to your account, including changes made offline when the device
  reconnects. Supabase Realtime carries connected-device updates.
- Exports the selected month as CSV and supports light/dark mode.
- Caches the app shell as an installable PWA. Your locally saved data remains
  available offline.

## Run it on your computer

You'll need Node.js 22 or newer and npm.

1. Clone this repository and open a terminal in the project folder.
2. Install packages:

   ```sh
   npm install
   ```

3. Configure Supabase (steps below). For a local-only trial, you can skip this:
   the app still saves data in this browser, but sign-in and cross-device sync
   will be unavailable.
4. Start the development server:

   ```sh
   npm run dev
   ```

   Open the local URL printed by Vite, usually `http://localhost:5173`.

Run the unit tests with `npm test`; run a production type-check/build with
`npm run build`.

## Set up Supabase

Supabase provides email/password accounts and the private database row used to
sync each account's app data.

1. Create a free project at [supabase.com](https://supabase.com/) and wait for
   its database to finish starting.
2. In your Supabase project, open **SQL Editor**, create a new query, paste the
   contents of [`supabase/schema.sql`](supabase/schema.sql), and run it. This
   creates the `user_data` table, enables Row Level Security, and adds policies
   that only allow an authenticated user to read or change their own row.
3. In **Project Settings → API**, copy the Project URL and the publishable
   (or legacy `anon`) key. These are browser-safe public values; **never use a
   `service_role` key in this app**.
4. For local development, create a file named `.env.local` in the project
   folder and add:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
   ```

   Replace both values with those from your project. Restart `npm run dev`
   after changing environment variables.
5. In **Authentication → Providers**, make sure Email is enabled. Supabase may
   require email confirmation before a new account can sign in; if so, confirm
   the message sent to your email.

The browser stores a local copy for offline use. The signed-in account's cloud
copy is a single JSON document protected by `user_data` RLS. Keep the Supabase
project URL and public key available for deployment; do not commit `.env.local`.

## Deploy to GitHub Pages

The included GitHub Actions workflow runs tests, builds the site, and deploys
each push to `main`.

1. In the GitHub repository, open **Settings → Secrets and variables →
   Actions** and add these repository secrets:
   - `VITE_SUPABASE_URL` — your Supabase Project URL.
   - `VITE_SUPABASE_ANON_KEY` — your Supabase publishable or legacy anon key.
2. Open **Settings → Pages** and set the build/deployment source to **GitHub
   Actions**.
3. Push to `main`, or run **Actions → Deploy to GitHub Pages → Run workflow**.
   When the deployment finishes, the Pages URL appears in the workflow run or
   under **Settings → Pages**.
4. In Supabase, open **Authentication → URL Configuration** and set **Site URL**
   to your Pages URL. Add that same URL to **Redirect URLs**. Keep
   `http://localhost:5173/**` there too if you use email confirmation locally.

The Vite build automatically uses the repository subpath required by GitHub
Pages. The PWA can be installed from the browser's install option after visiting
the deployed site over HTTPS.

## Project structure

- `src/lib/dates.ts` — local calendar helpers.
- `src/lib/stats.ts` and `src/lib/game.ts` — live dashboard and progression
  calculations.
- `src/lib/data.ts` — local data model and storage.
- `src/lib/supabase.ts` — optional Supabase client configuration.
- `supabase/schema.sql` — database table, Realtime publication, and RLS.
- `.github/workflows/deploy.yml` — test, build, and GitHub Pages deployment.
