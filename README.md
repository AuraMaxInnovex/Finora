# FINORA – Your Money, Your Plans

A personal finance planner built around a daily budget rollover calendar. It has:

- a live balance
- **My Daily Spends**: a one-line quick add, two-tap expenses and one-tap fixed-price items
- a salary card showing what you've spent since payday and what's left
- a rent card
- bills and repeating payments
- spending limits and insights
- a No-Spend Challenge
- savings goals
- a monthly report with CSV export
- a calculator
- 14 themes, including 5 photo backgrounds

It's built with React, Vite and TypeScript. The website version saves to **Supabase**, which handles both the database and sign-in, and it can be installed as a **PWA**. Without Supabase it still runs fully, saving to the browser.

Everything here runs on free tiers: GitHub, Vercel Hobby and Supabase Free.

---

## 1. Run it on your computer

You need Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173  (no Supabase needed: saves in the browser)
```

Useful scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit tests (money rules, rollover, rent, insights, calculator, sync queue) and database tests |
| `npm run test:e2e` | Browser tests on the production build (run `npx playwright install chromium` once) |
| `npm run build` | Production website build in `dist/` (includes the PWA service worker) |
| `npm run build:artifact` | Build for a Claude artifact in `dist-artifact/` |

## 2. Set up Supabase (free)

1. Create a project at <https://supabase.com>. Choose the region closest to you, for example Mumbai.
2. Open **SQL Editor** in the dashboard, paste in `supabase/migrations/0001_init.sql`, and click **Run**.
   - This creates the tables with row-level security, so each signed-in user can only read and change their own rows.
   - The file is safe to run again.
3. Go to **Authentication → URL Configuration**.
   - Set **Site URL** to your Vercel address, for example `https://finora-yourname.vercel.app`.
   - Add `http://localhost:5173` under Redirect URLs.
4. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.
5. For local development, copy `.env.example` to `.env.local` and fill in both values.

The anon key is meant to be public. Row-level security, not the key, protects the data. Never put the `service_role` key in this project.

## 3. Put it on GitHub

```bash
git init
git add .
git commit -m "FINORA"
git branch -M main
git remote add origin https://github.com/<you>/finora.git
git push -u origin main
```

`.env.local` is in `.gitignore`, so your keys aren't uploaded.

## 4. Deploy on Vercel (free)

1. Go to <https://vercel.com>, click **Add New → Project**, and import the GitHub repository. Vercel detects Vite from `vercel.json`.
2. Under **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Click **Deploy**. From then on, every push to `main` redeploys automatically.
4. Open the site on your phone and choose **Add to Home Screen** (or **Install app**) to use it as an app.

## 5. Move your data from the Claude artifact

1. In the artifact, go to **Settings → Data & backup → Download backup**.
2. On the website, go to **Settings → Data & backup → Choose backup file**.

The backup format is the same in both, so everything comes across: settings, entries, repeating payments, goals and notes.

---

## How the money rules work

All of the rules live in `src/lib/engine.ts`, and `tests/unit/engine.test.ts` tests them.

**Available balance**
- Balance = starting balance + money received − money spent.
- Only entries dated on or after the starting date count. Older ones are already included in the starting balance.
- Planned and pending expenses, and expected income, never change the balance.

**Daily rollover**
- Available = daily allowance + yesterday's carry-forward.
- Result = available − actual day-to-day spending.
- Tomorrow's carry-forward = today's result.
- Fixed-cost categories (Rent, Electricity, Internet, EMI by default) stay outside the daily allowance. You can change which ones in Settings.

**Repeating payments and rent**
- These show as planned until you pay them.
- Paying one creates a single entry linked to that occurrence.
- The database allows only one entry per occurrence, so a bill can never be deducted twice.

**Insights, report and no-spend**
- These are calculated only from entries you recorded.
- A no-spend day is a day with no actual expense. Planned expenses don't break a streak.

## How data is kept safe

All of this is in `src/store/` and tested in `tests/unit/store.test.ts`.

- Every change is checked (`src/lib/validate.ts`, which mirrors the database's own rules) and applied straight away on screen.
- Each change is then written to this device and added to a queue. The queue is sent to Supabase in order and retried with backoff.
- If you close the tab or lose your connection, queued changes stay on the device and are sent on your next visit. Nothing is lost on refresh.
- The app shows **Syncing…** or **Offline · N changes saved on this device** until everything has been sent.
- Signing out with unsent changes keeps them on that device until you sign in there again.

## Project layout

```
src/lib/        money engine, dates, money format, calculator, quick entry, validation, files, themes, demo data
src/store/      offline-first store, Supabase backend, Claude-artifact backend, row mapping
src/app/        app shell, routing/toasts/modals, sign-in, shared actions
src/pages/      Dashboard, Calendar, Transactions, Bills, Budgets, Goals, Analytics, Settings
src/modals/     entry form, calculator, rent, spend popup, goals, budgets, notes…
supabase/       database migration (tables, constraints, row-level security)
tests/          unit/ (engine, calculator, store) · db/ (schema + RLS on Postgres) · e2e/ (Playwright)
```

## Photo themes

The photo themes use wallpapers you supplied (in `src/assets/`). That's fine for personal use, but check each image's licence before publishing the site publicly. The black hole image carries its artist's credit (©Astropeppers). To swap a photo, replace the `.webp` file and keep the same name.
