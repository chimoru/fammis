# Fammis – notes for Claude Code

Family PWA (installed on iPhone/iPad home screens): recipes, weekly dinner plan and
shopping lists for adults; chores with points and weekly allowance for kids.
The full build plan is in `PLAN.md`. Follow it phase by phase and stop for approval
after each phase.

## Rules

- **UI text in Swedish.** Code, identifiers, file names, SQL, comments, workflow names
  and commit messages in English.
- **Time zone:** Europe/Stockholm. Weeks start on Monday, ISO week numbers.
- **Database changes only via migrations** in `supabase/migrations/` (Supabase CLI).
  No manual dashboard changes except those listed in `PLAN.md`.
- **Row Level Security on every table**, no exceptions. Write the RLS policies in the
  same migration as the table.
- **Explicit grants:** the project has "Grant API access to new tables automatically"
  turned OFF. Every migration that creates a table, view or function used by the app must
  include the needed `GRANT`s (normally to `authenticated` only; never to `anon` unless
  the plan says so, e.g. `ping()`). "Enable RLS on new tables automatically" is ON as a
  safety net, but migrations still enable RLS explicitly.
- **Migrations must be forward compatible:** add tables/columns; never drop or rename
  anything without asking first. The database is production, there is no test environment.
- **Secrets never in frontend or repo** (the repo is public). The service role key and
  other secrets live only as Edge Function secrets / GitHub secrets. Only
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` go to the frontend.
- **No personal data in the repo:** no real names (including the kids'), emails, phone
  numbers, addresses, birth dates, photos or PIN codes in code, test/seed data,
  comments, commits, PRs or this file. Use made-up examples ("Förälder 1", "Barn 1").
- **Before every commit/push:** check that no personal data, keys or `.env` files are
  included. `.env*` is git-ignored (except `.env.example`).
- **Workflow:** every change on its own branch with a pull request (summary in Swedish:
  what changed and what to test). Never push directly to `main`. Pushing to `main`
  deploys the database, Edge Functions and the site via GitHub Actions.
- Build the simplest thing that works. No features that are not in `PLAN.md`.
- End each phase by running `npm run build` and `npm run lint`, and list what to test
  manually.
- Keep the **Status** section below up to date after every work session (technical
  notes only).

## Tech stack

React + Vite + TypeScript, Tailwind CSS v4, React Router (`HashRouter`, required for
GitHub Pages), TanStack Query, `@supabase/supabase-js`, zod, date-fns (Swedish locale),
`vite-plugin-pwa` with `injectManifest` (own service worker), Supabase (Auth, Postgres,
Edge Functions, Realtime, pg_cron), GitHub Pages.

## Project structure

```
src/
  main.tsx              App entry: QueryClientProvider + AuthProvider + HashRouter
  App.tsx               Top-level routing: login / set password / household setup / parent tabs
  auth/                 Session state (AuthProvider, useAuth) and email-link redirect handling
  data/                 Row types and TanStack Query hooks per table (members.ts, …)
  components/           Shared UI (ui.tsx, ParentLayout with tab bar, forms)
  pages/                One component per page (auth/, settings/, …)
  lib/supabase.ts       Supabase client (public URL + publishable key from env), appUrl()
  lib/errors.ts         Translates errors to Swedish messages
  sw.ts                 Service worker (app shell precache; push added in phase 6)
public/                 favicon.svg, icons/ (placeholder PWA icons)
scripts/                generate-icons.mjs (npm run icons)
supabase/
  config.jsonc          Supabase CLI config (local) + per-function settings
  migrations/           SQL migrations (the only way to change the database)
  functions/            Edge Functions (Deno), e.g. invite-parent/
  tests/rls.test.mjs    RLS tests on PGlite (npm run test:db)
.github/workflows/
  ci.yml                Lint, type check, build and RLS tests on every pull request
  supabase-deploy.yml   On push to main: supabase db push + functions deploy
  pages-deploy.yml      After a successful Supabase deploy: build and publish to Pages
```

## Conventions

- **Auth redirects:** Supabase uses the implicit flow; email links (invite, password
  reset) return with tokens in the URL hash, which clashes with HashRouter.
  `src/auth/authRedirect.ts` reads the hash before the Supabase client is created:
  `type=invite|recovery` → the user must set a password; `error_code` → shown on the
  login page. Redirect target is `appUrl()` (must be in the Auth redirect allow list).
- **Data access:** one hook module per table in `src/data/`. Row types are written by
  hand in `src/data/types.ts`.
- **Edge Functions:** use `withSupabase({ auth: "user" })` from `@supabase/server`
  (verifies the JWT, handles CORS, gives `ctx.supabaseAdmin`). `verify_jwt` is false in
  `config.jsonc` because the function verifies the JWT itself. Return errors as
  `{ error: "<code>" }`; the frontend maps codes to Swedish in `src/lib/errors.ts`.
  Type-check locally with `npx deno@2 check --config deno.json --no-lock index.ts`
  inside the function folder.
- **RLS tests:** every new table/policy gets cases in `supabase/tests/rls.test.mjs`.
  The test stubs `auth.uid()` via `request.jwt.claim.sub` and the roles
  `anon`/`authenticated`/`service_role`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Type check + production build to `dist/` |
| `npm run lint` | oxlint |
| `npm run typecheck` | TypeScript only |
| `npm run icons` | Regenerate placeholder icons |
| `npm run test:db` | RLS tests on an in-memory Postgres (PGlite) |
| `npx supabase ...` | Supabase CLI (installed as a dev dependency) |

## GitHub configuration

- **Secrets:** `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID`.
- **Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **Pages:** Settings → Pages → Source: GitHub Actions.
- The build sets Vite `base` from `BASE_PATH` (`/<repo-name>/` in the Pages workflow).

## Manual Supabase dashboard settings

These cannot be set from the repo (the CI token has no Auth config permission):

- Authentication → Sign In / Providers: **Allow new users to sign up = off**.
- Authentication → URL Configuration: Site URL `https://chimoru.dev/fammis/`,
  Redirect URLs `https://chimoru.dev/fammis/` and `http://localhost:5173/`.
- First parent created by hand (Authentication → Users → Add user). On first login
  the app asks for household name and display name (`create_household()`).

## Status

- **Current phase:** 1 – Family and parents (in review, awaiting approval).
- **Phase 0:** done (scaffold, PWA, workflows, Supabase project linked, Pages live).
- **Phase 1 (this branch):** `households` + `members` with RLS and helper functions
  (`my_member_id`, `my_household_id`, `is_parent`), `create_household()` RPC,
  parent login/logout/forgot password/set password, parent tab layout, Settings →
  Family (add/edit/delete children, edit parents), `invite-parent` Edge Function,
  RLS tests (38 cases) in CI.
- **Next:** phase 2 – recipes.
- **Infrastructure notes:**
  - Supabase project: region eu-north-1 (Stockholm), Postgres 17, free tier.
  - `SUPABASE_ACCESS_TOKEN` is a project-scoped token with only: Project settings (read),
    Migrations (read/write), Database config (read), Connection pooling (read),
    Edge Functions (read/write). Permissions cannot be changed after creation; if a
    deploy fails with a permission error, create a new token and replace the secret.
  - `supabase link` warns that the token cannot read secret API keys. Expected and harmless.
  - Supabase's built-in email service only delivers to members of the Supabase
    organization and is heavily rate limited. Inviting someone outside the org needs
    custom SMTP (Authentication → Emails → SMTP Settings). Not set up yet.
  - Commits in this repo use the GitHub noreply email (repo-local git config), so no
    personal email ends up in the public history.
- **Decisions:**
  - Supabase CLI is an npm dev dependency (`npx supabase`) so local and CI use the same version.
  - Pages deploy is a separate workflow triggered by `workflow_run` on "Supabase deploy"
    and only runs when it succeeded.
  - Lint uses oxlint (Vite template default).
  - First household is created through the `create_household()` RPC on first login
    instead of manual SQL, so no dashboard SQL is needed.
  - Members: parents may only insert/delete children without a login; `user_id` and
    `role` cannot be changed from the client (column grants). Children can read all
    member rows of their household (names, avatars) but change nothing.
  - `npm audit` reports moderate issues in build-time tooling of `vite-plugin-pwa`
    (workbox-build → minimatch). Not shipped to users; the "fix" would downgrade the plugin.
