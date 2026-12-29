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
  data/                 Row types and TanStack Query hooks per table (members, recipes,
                        pantry, mealPlan, shopping, kids, tasks, allowance),
                        recipeJson.ts (appendix A parser), superTasks.ts,
                        shoppingList.ts (list generation), shoppingCategories.ts, units.ts, ratings.ts
  components/           Shared UI (ui.tsx, Icon.tsx line icons, Skeleton.tsx loading
                        placeholders, Sheet.tsx bottom sheet,
                        ParentLayout with tab bar, forms)
  pages/                One component per page (auth/, settings/, recipes/, plan/,
                        shopping/, tasks/, kid/)
  lib/supabase.ts       Supabase client (public URL + publishable key from env), appUrl()
  lib/coinSound.ts      Retro coin sound (Web Audio, no file) for the kids' "Klar!" button
  lib/victorySound.ts   Retro fanfare for the kids' celebration when the star jar is full
  lib/retroSound.ts     Shared by the two sounds: one AudioContext and the note player
  lib/errors.ts         Translates errors to Swedish messages
  lib/functions.ts      callFunction(): calls an Edge Function, throws FunctionError(code)
  lib/recipeImage.ts    Crop 4:5 → 1024×1280 WebP (~120 KB) in the browser
  lib/useToday.ts       Today's date key; follows the device's clock while the app stays open
  lib/version.ts        App version ("v27") = run number of the Pages deploy workflow
  lib/viewportFix.ts    Workaround for the iPhone bug that leaves the tab bar too high
  lib/week.ts           ISO weeks (Monday start), date keys "yyyy-MM-dd", Swedish labels
  sw.ts                 Service worker: app shell precache, push → notification + badge
  lib/push.ts           Web Push subscribe/unsubscribe, setBadge()
public/                 favicon.svg, icons/ (app icons: four faces on coloured tiles), avatars/ (20 pixel-art
                        profile pictures)
scripts/                generate-icons.mjs (npm run icons: app icons + favicon),
                        generate-avatars.py (draws public/avatars)
supabase/
  config.jsonc          Supabase CLI config (local) + per-function settings
  migrations/           SQL migrations (the only way to change the database)
  functions/            Edge Functions (Deno): invite-parent, kid-account,
                        kid-device-register, kid-profiles, kid-login, notify-parents,
                        import-recipe-url, drive-import, save-recipe-link,
                        update-image-list
  functions/_shared/    kid.ts (helpers), recipeFormat.ts (appendix A parser, also used
                        by the app), recipeWeb.ts (JSON-LD + ingredient parser),
                        safeFetch.ts (public URLs only), google.ts (service account + Drive)
docs/                   google-drive-setup.md (user guide, Swedish)
  tests/rls.test.mjs    RLS tests on PGlite (npm run test:db)
.github/workflows/
  ci.yml                Lint, type check, build and RLS tests on every pull request
  keepalive.yml         Twice a week: call ping(); re-enables itself via the GitHub API
  supabase-deploy.yml   On push to main: supabase db push + functions deploy
  pages-deploy.yml      After a successful Supabase deploy: build and publish to Pages
```

## Conventions

- **Auth redirects:** Supabase uses the implicit flow; email links (invite, password
  reset) return with tokens in the URL hash, which clashes with HashRouter.
  `src/auth/authRedirect.ts` reads the hash before the Supabase client is created:
  `type=invite|recovery` → the user must set a password; `error_code` → shown on the
  login page. Redirect target is `appUrl()` (must be in the Auth redirect allow list).
- **Signing out:** always use `signOut()` from `src/lib/supabase.ts` (this device only). The
  supabase-js default signs the user out on every device.
- **Data access:** one hook module per table in `src/data/`. Row types are written by
  hand in `src/data/types.ts`.
- **Edge Functions:** use `withSupabase({ auth: "user" })` from `@supabase/server`
  (verifies the JWT, handles CORS, gives `ctx.supabaseAdmin`). `verify_jwt` is false in
  `config.jsonc` because the function verifies the JWT itself. Return errors as
  `{ error: "<code>" }`; the frontend maps codes to Swedish in `src/lib/errors.ts`.
  Type-check locally with `npx deno@2 check --config deno.json --no-lock index.ts`
  inside the function folder.
- **Recipes:** saved through the `save_recipe(p_recipe, p_ingredients)` RPC (security
  invoker, one transaction, replaces all ingredients). Imported recipes are saved with
  `status = 'draft'` and opened in the form; the library only lists published recipes.
- **Recipe images:** private bucket `recipe-images`, path `<household_id>/<recipe_id>.webp`,
  storage policies allow parents of that household only. Shown via signed URLs
  (`useRecipeImageUrls`, one batch request, cached ~50 min). WebP is encoded with
  `canvas.toBlob`; Safari cannot encode WebP, so `@jsquash/webp` (WASM, lazy-loaded) is
  the fallback. The image is deleted before its recipe.
- **Weekly plan:** one `meal_plan_entries` row per household and date (recipe *or* free
  text), upserted on `household_id,date`. Route `/veckoplan?vecka=<monday>`.
  Press and hold a dinner and drag it to another day; the days in between shift one step the
  other way, empty days too (`src/lib/useDragToMove.ts`, `useMoveMealPlanEntry`). A move is one
  upsert of all affected days, so no dinner is lost halfway; an empty day then becomes a row
  without content. Shopping lists already created are not changed.
- **Shopping lists:** generated in the browser by `buildShoppingItems()` (scale by
  planned/recipe servings, merge by normalized name, convert within volume and weight,
  keep the unit when all rows share it) and saved with the `create_shopping_list()` RPC.
  Pantry staples are matched by normalized name at display time and shown in a
  collapsed section. Items are grouped by store section when the list is shown:
  `src/data/shoppingCategories.ts` finds the category from the Swedish name (nothing is
  stored). An item in the wrong section = add or change a keyword there.
  `shopping_list_items.used_in` is a copy of the dinners an item is for, made when the list
  is created; the book button on a row shows it. `shopping_list_items` is in the `supabase_realtime` publication;
  the list page subscribes and refetches on any change.
- **Kid login:** children have auth accounts with the made-up email
  `<member_id>@barn.fammis.invalid` and a random password (never shown). PIN hashes
  (PBKDF2) and device token hashes (SHA-256) live in `member_secrets` / `kid_devices`,
  which have RLS on and no policies: only Edge Functions (service role) touch them.
  Parents read status through `list_kid_logins()`, `list_kid_devices()` and revoke with
  `revoke_kid_device()`. Two device modes: single child (`kid_devices.member_id` set, no
  PIN) and shared (profile picker + PIN, 5 wrong → locked 5 min). `kid-login` returns a
  `hashed_token` from `generateLink({ type: 'magiclink' })` (no email is sent) and the app
  calls `verifyOtp`. The device token is in localStorage (`src/auth/kidDevice.ts`); a
  revoked device is detected via `kid-profiles` (401 `device_revoked`) and cleared.
- **Tasks and points:** `tasks` (daily with ISO weekdays 1–7, weekly, once) are normally
  archived (`active = false`, keeps history). Parents can also delete one for good with
  `delete_task()` (security definer, parents of the household only): its instances go with
  it (on delete cascade), so its points leave `weekly_points`; closed `allowance_weeks` keep
  their locked result. Direct DELETE on `tasks` is not granted. `ensure_task_instances(week)` is called whenever a week is shown
  (`useWeekInstances`); it creates missing instances (not before the task's creation day,
  weekly ones due Sunday) and removes not-yet-done instances from today on that no
  longer match. Children change instances only via `complete_task` / `undo_complete`
  (only on the due day; weekly tasks all week, Stockholm time); parents via
  `approve_task` (also from todo = "done on the child's behalf") / `reject_task`.
  `weekly_points` is a security-invoker view. Allowance: `allowance_settings` (upserted),
  `close_allowance_week` locks the result (threshold rule), `mark_allowance_paid`. RPC
  errors use custom SQLSTATEs FM001–FM006, mapped in `src/lib/errors.ts`.
- **Super tasks ("Superuppgift"):** `tasks.is_super` (daily only, chosen at creation). Each chosen
  day is an ordinary instance worth 0 points; `settle_super_task()` puts the task's points on the
  week's last instance when all are approved and takes them back if a new day is added.
  `reject_task` on a part sets `failed` (final for the child); a past `todo` part counts as failed in
  the app (`src/data/superTasks.ts`). `approve_task` works on failed and missed parts, so a parent
  can correct a day. Parts never count as "på väg in" (`pendingPoints()`).
- **One week only:** `tasks.only_week` (a Monday, null = every week) for daily and weekly tasks,
  super tasks included; `task_schedule()` applies it.
- **Time of day:** `tasks.day_part` puts a task in a section of the day; names and order in
  `src/data/dayParts.ts`. Sections without tasks are not shown. Weekly tasks ignore it (they are in
  "Veckans uppdrag"). A super task's card is in its section on days with a part, below them otherwise.
- **Max points:** `src/data/maxPoints.ts` works out the most points a child can get in a week, in
  the browser: the tasks that repeat every week, plus each week that differs (one-week tasks,
  dates, tasks added midweek). It mirrors `task_schedule()`; change both together. Shown per child
  on Hantera uppgifter and, with the unsaved values, pinned in the task form.
- **Notifications:** when a task instance becomes `pending`, the trigger
  `task_instances_notify_parents` calls `notify-parents` with pg_net (a "database
  webhook" written as a migration; the function URL is in the migration). The function
  needs no key: it only sends for a pending instance whose `notified_at` is older than
  `completed_at`, then sets `notified_at`. It encrypts with `npm:web-push` and sends with
  `fetch`; 404/410 subscriptions are deleted. Payload `{ title, body, badge, url, tag }`;
  the service worker shows it and calls `setAppBadge`. The app also sets the badge to the
  number of pending tasks (ParentLayout) and clears it on sign-out. VAPID: public key in
  `VITE_VAPID_PUBLIC_KEY` (GitHub variable), private key + subject as Supabase secrets
  (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), set with
  `npx supabase secrets set --env-file supabase/.env.vapid` (git-ignored file).
  Push on iOS works only in the installed home-screen app.
- **Recipe import:** `import-recipe-url` fetches the page with `fetchPublicText()` (only
  public http(s) hosts, every redirect re-checked, 10 s, 3 MB), reads the schema.org
  Recipe from JSON-LD (also `@graph`, array `@type`, entity-encoded `ld&#x2B;json`) and
  parses ingredient lines (`parseIngredientLine`: "2 1/2 dl", "½ tsk", "2 klyftor", hg→g,
  cl→ml). It only returns data; the app saves a draft. Coop has no JSON-LD (fails with
  `no_recipe`); ICA and Arla work.
- **Google Drive:** a service account (key in secret `GOOGLE_SERVICE_ACCOUNT_KEY`, folder in
  `DRIVE_INBOX_FOLDER_ID`) can read, move and update files in the shared folder, but it
  has no storage, so it cannot create files in a personal Drive. The subfolders
  `Importerat`/`Fel` and `new-instagram-links.txt` are created by the user (guide).
  `drive-import` (user or secret auth, max 20 files per run) logs every file in
  `drive_import_log` so nothing is imported twice even if a move fails.
  `save-recipe-link` appends "date · name · url" to `new-instagram-links.txt`.
- **Images for recipes without one:** all recipes with no `image_path` are listed in
  `missing-images.txt` (created by the user) with the file name the image must have,
  `bild-<title>-<first 8 characters of the recipe id>.webp`. `_shared/missingImages.ts`
  rewrites the whole file from the database: `update-image-list` in the background after a
  recipe is saved or deleted, and `drive-import` on every run. `drive-import` attaches the
  images (webp/jpg/png, max 5 MB) by the id in the name and never replaces an existing one.
- **Errors and crashes:** every user-facing error goes through `errorMessage()` (Swedish,
  incl. offline detection for Chrome/Safari/Firefox). `ErrorBoundary` shows a reload
  screen instead of a blank page.
- **Parent design ("Salvia"):** warm light grey background, white cards and sage green. All
  colours are tokens in `@theme` in `src/index.css` (`paper`, `sand`, `line`, `ink`, `muted`,
  `sage`, `sun`, `danger` + variants); use those, not Tailwind's default palette. The font is
  Figtree (bundled via `@fontsource-variable/figtree`). Inputs use the `field` utility, icons
  come from `Icon.tsx`. `Card` has `p-4` only when no `className` is given. The tab bar has
  five tabs; Settings opens from the profile picture on the start page. Changes to a day in
  the week plan are made in a `Sheet` behind the three-dot button. `PageHeader` is pinned
  while the page scrolls; pass controls that must stay visible with it as `pinned`.
- **Loading (parents' screens):** never "Laddar …" text. Wrap what is loaded in `Handoff`
  (`components/Skeleton.tsx`) with a skeleton of the same shape and size, built from `Bone`,
  `TextBone` and the row/field helpers; it fades away on top of the content. Wait for all queries
  that decide the page's height, so nothing jumps. While the app starts, `ParentSkeleton` is shown
  if the saved login is an adult's (`auth/storedLogin.ts`). The kids' screens and the login pages
  keep `FullScreenLoader`.
- **Page height and scrolling:** full-height screens use the `min-h-page` utility, never
  `min-h-screen`: 100vh ignores the body's safe-area padding and makes short pages scroll.
  `overscroll-behavior-y: none` on `html` stops the "rubber band" at both ends of a page.
  ParentLayout opens every new page from the top, and tapping the open tab scrolls up. After a
  swipe back the browser restores the position itself, except on recipes (always from the top).
- **Kids' design ("Stjärnjakten"):** kid screens use the Fredoka font (bundled via
  `@fontsource/fredoka`, precached), `kid-*` colours and the `kid-sticker` / `kid-press`
  utilities from `src/index.css`, and components in `src/components/kid/` (StarJar,
  StarIcon, KidCelebration). Every kid screen uses `KidMain` (or calls `useKidBackground()`) so the status bar,
  home indicator and overscroll areas match it. Points are called "stjärnor" for kids. The celebration shows
  once per child and week (localStorage `fammis.celebrated.<member>.<week>`).
- **Adult login from the kids' screens:** `AdultGate` (small padlock, bottom right) asks a
  multiplication question (6–9 × 6–9, new one after a wrong answer) before it leads to the login
  page. It prevents accidents and is not a security boundary; the parent still signs in.
- **Kid theme:** `households.kid_theme` (null = normal look, `christmas`) is a seasonal theme for
  the kids' screens, chosen in Settings ("Tema för barnvy", a select menu) for the whole household.
  `KidMain` (the frame of every kid screen) draws the background, lights, ground and snowfall
  from `components/kid/christmas.tsx`; `kid-profiles` returns `theme` for the profile picker,
  where nobody is signed in. Decorations are `aria-hidden` and `pointer-events-none`, and stand
  still with "reduce motion". The snow ground lies behind the content, so it never makes a page longer. A new theme = a value in the check constraint (migration),
  `KidTheme`, an option in the menu and its drawing in `KidMain`.
- **Avatars:** `members.avatar` holds a pixel-art key (`src/data/avatars.ts`, same list as
  the column's check constraint); `MemberAvatar` falls back to `avatar_emoji`, then the
  initial. Children change their own picture and colour only through `set_my_avatar()`.
  A new avatar = a sprite in `scripts/generate-avatars.py`, its key in `avatars.ts` AND a
  migration that extends the check constraint.
- **Task pictures:** `tasks.emoji` stores an emoji as a key; `TaskIcon` draws the matching
  sticker-style SVG (`src/data/taskIcons.ts` lists them), unknown or null → the star. Never
  render `task.emoji` as text. A new picture = an entry in `taskIcons.ts` and a drawing in
  `TaskIcon.tsx` (48×48 grid, `ink` outline); no migration needed.
- **Upserts:** supabase-js `upsert()` becomes `INSERT … ON CONFLICT DO UPDATE SET` *every
  sent column*, including the key columns. A table that is upserted from the client needs
  UPDATE grants on all those columns, and its update policy `with check` must be as strict
  as the insert policy. RLS tests must use that exact SQL form (see `upsertRating`).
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
| `npm run icons` | Regenerate the app icons and favicon (four faces, drawn as SVG in the script) |
| `npm run test:db` | RLS tests on an in-memory Postgres (PGlite) |
| `npx supabase ...` | Supabase CLI (installed as a dev dependency) |

## GitHub configuration

- **Secrets:** `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID`.
- **Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`.
- **Pages:** Settings → Pages → Source: GitHub Actions.
- The build sets Vite `base` from `BASE_PATH` (`/<repo-name>/` in the Pages workflow).

## Manual Supabase dashboard settings

These cannot be set from the repo (the CI token has no Auth config permission):

- Authentication → Sign In / Providers: **Allow new users to sign up = off**.
- Authentication → URL Configuration: Site URL `https://chimoru.dev/fammis/`,
  Redirect URLs `https://chimoru.dev/fammis/` and `http://localhost:5173/`.
- Google Drive secrets (`GOOGLE_SERVICE_ACCOUNT_KEY`, `DRIVE_INBOX_FOLDER_ID`) are set
  with `npx supabase secrets set` as described in `docs/google-drive-setup.md`.
- First parent created by hand (Authentication → Users → Add user). On first login
  the app asks for household name and display name (`create_household()`).

## Status

- **Current phase:** 8 – Start page and polish (in review, awaiting approval). Last phase.
- **Phase 0:** done (scaffold, PWA, workflows, Supabase project linked, Pages live).
- **Phase 1:** done and tested in production (households, members, RLS helpers,
  `create_household()`, parent auth flows, tab layout, Settings → Family, `invite-parent`).
- **Phase 2 (this branch):** `recipes`, `recipe_ingredients`, `recipe_ratings`,
  `pantry_staples`, `save_recipe()` RPC, `recipe-images` bucket + storage policies;
  library (search, tag filter, sort by adults' or a child's rating, drafts list),
  recipe page with per-member star ratings, recipe form with image upload, paste-JSON
  import as draft, Settings → Pantry staples. Also revoked EXECUTE on Supabase's
  `rls_auto_enable()`. Merged and deployed. Fix: rating upsert needed UPDATE grants
  on the key columns (migration `fix_recipe_rating_upsert`). RLS tests: 91 cases.
- **Phase 2:** done and tested in production.
- **Phase 3 (this branch):** `meal_plan_entries`, `shopping_lists`, `shopping_list_items`,
  `create_shopping_list()` RPC, realtime publication; week view with recipe picker
  (children's ratings), free text and servings; shopping list generation, check-off
  (optimistic), own items, collapsed pantry staples, realtime sync, delete list.
  RLS tests: 123 cases. Merged, deployed and tested in production.
- **Phase 4 (this branch):** `member_secrets`, `kid_devices` (+ `member_id` for single-child
  devices, a plan change agreed with the user), RPCs for status/devices/revoke, Edge
  Functions `kid-account`, `kid-device-register`, `kid-profiles`, `kid-login`; Family →
  PIN / remove login; Settings → Kids' device ("Barnens enhet": mode choice, register,
  revoke); kids'
  screens (auto sign-in, profile picker, PIN pad, lock, switch profile, adult login).
  RLS tests: 159 cases. Merged, deployed and tested in production. UI wording is
  "Barnens enhet" (iPad or phone).
- **Phase 5 (this branch):** `tasks`, `task_instances`, `weekly_points`, `allowance_settings`,
  `allowance_weeks` + RPCs; Uppgifter tab (review list, week results with close/pay,
  points per child, child's week, manage tasks), allowance settings under Family → child,
  kid home page (week strip, today open, "Veckans uppdrag", allowance meter with points
  "på väg in"). RLS tests: 240 cases. Merged, deployed and tested in production
  (closing a week can first be tested after the week has ended).
- **Phase 6 (this branch):** `push_subscriptions`, `task_instances.notified_at`, pg_net
  trigger, `notify-parents`, service worker push/notificationclick, Settings →
  "Aktivera notiser", app badge + count on the Uppgifter tab. RLS tests: 261 cases.
  Merged, deployed and tested on an iPhone.
- **Phase 7 (this branch):** `import-recipe-url`, `drive-import`, `save-recipe-link` (Instagram
  links to `new-instagram-links.txt`, an addition agreed with the user), `drive_import_log`,
  Recept → Importera page (four ways), `docs/google-drive-setup.md`. RLS tests: 268 cases.
  Merged, deployed; Drive import and Instagram links tested by the user.
- **Phase 8 (this branch):** parent start page (dinner today, week, review count, points,
  latest list), `ping()` + `keepalive.yml`, install page (`/installera`, also before
  login), loading/empty states, Swedish offline/auth errors, ErrorBoundary.
- **Kids' design (branch feat/kids-design):** Stjärnjakten kid view (star jar, week strip,
  sticker task cards, "Veckans uppdrag", celebration), kid avatar picker, pixel-art
  avatars everywhere, redesigned profile picker and PIN pad. Design canvas: claude.ai
  artifact "Fammis – barnvyn (designförslag)". RLS tests: 278 cases.
- **Delete tasks (branch feat/delete-tasks):** `delete_task()` + "Ta bort" on the task form
  and in the archived list. RLS tests: 291 cases.
- **Parent redesign (branch claude/project-thread-8cjgrq):** all adult screens restyled
  ("Salvia"), five tabs instead of six, week plan sheet, notification switch. No database
  changes; the kids' screens are unchanged.
- **Task pictures (branch claude/project-thread-4imvod):** 16 own drawings replace the emojis
  in the task form, the parents' lists and the kids' view. No database changes.
  Later 20: sleep, alarm clock, toy box and pot added, clearer vacuum cleaner.
- **Images for recipes without one (branch claude/project-thread-23o1wm):** `missing-images.txt`,
  `update-image-list`, image attaching in `drive-import`. First only link recipes, then all. No database changes.
- **Pinned page headers (branch claude/project-thread-6or22j):** `PageHeader` is sticky, with
  the recipe filters, week picker and shopping list progress/add field in it. No database
  changes.
- **New app icon (branch claude/project-thread-w6wglz):** four sticker-style faces replace the
  pixel-art pot. `generate-icons.mjs` draws an SVG and renders it with `@resvg/resvg-js` (dev
  dependency). iPhones show it after the app is re-added to the home screen. No database
  changes.
- **Christmas theme (branch claude/project-thread-maxb1e):** `households.kid_theme` with a menu
  in Settings; snowfall, snow and lights on the kids' screens. `kid-profiles` returns the theme.
  RLS tests: 299 cases.
- **No unwanted sign-outs (branch claude/project-thread-9e8xgy):** sign-out affects only the
  current device, a failed background refresh keeps the page, and the kids' device retries a
  failed sign-in every 15 s. No database changes.
- **Adult gate (branch claude/project-thread-i21z7u):** `AdultGate` replaces "Vuxen? Logga in här"
  and the child's "Logga ut" link. No database changes.
- **No link menu or text selection (branch claude/project-thread-l0lrus):** in the installed app,
  holding a link or a picture no longer opens the iPhone's preview and menu, and text can only be
  selected in form fields and in a recipe's ingredients and steps (`src/index.css`). No database
  changes.
- **App version (branch claude/project-thread-fti0dr):** small version number at the bottom of
  Settings (under "Logga ut"), on the login page and on the kids' screens (next to the padlock). No database changes.
- **Tab bar moved up (branch claude/project-thread-dvjgwd):** `startViewportFix()` nudges the page
  by 1px when iOS leaves the visible area out of step after the keyboard closes. Not reproduced
  on a device. If it comes back: let an inner element scroll instead of the page, with the tab
  bar in normal flow. No database changes.
- **Shopping list sections (branch claude/project-thread-47cvpq):** items grouped by store
  section, and a button per item that shows which recipes it is for (`used_in`, migration
  `shopping_item_recipes`). RLS tests: 305 cases.
- **No needless scrolling (branch claude/project-thread-tg48uf):** pages that fit on the screen
  do not scroll, and no page can be pulled past its top or bottom. Tapping the open
  tab scrolls to the top. No database changes. Follow-up: the winter theme's snow
  ground no longer adds height to the kids' pages. Recipes always open from the top.
- **Coin sound (branch claude/project-thread-l40nai):** "Klar!" in the kids' view plays an own retro
  coin sound (`src/lib/coinSound.ts`), not a copy of a game's. No database changes.
- **One way to add a task (branch claude/project-thread-6vu0kg):** the "Ny" button on Hantera
  uppgifter is gone; tasks are added with "Lägg till" next to each child. No database changes.
- **Move dinners in the week plan (branch claude/project-thread-o8gq3e):** hold and drag a dinner
  to another day. First a swap of two days, now the days in between shift. No database changes.
  RLS tests: 310 cases.
- **The app follows the date (branch claude/project-thread-vxo2g9):** `useTodayKey()` / `useToday()`
  move the kids' page and the parents' pages to the new day (and week) while the app stays open.
  No database changes.
- **Skeleton loading (branch claude/project-thread-yogela):** grey placeholders in the shape of each
  page while it loads, on all parent pages, then a short fade to the content. Recipe photos fade in.
  No database changes; the kids' screens are unchanged.
- **Victory sound (branch claude/project-thread-vwnv3s):** the celebration for a full star jar plays an
  own fanfare. If iOS blocks sound because nobody has tapped yet, it plays on the first tap. No
  database changes.
- **Super tasks and tasks for one week (branch claude/project-thread-gha8z3):** see Conventions;
  migration `super_tasks`. RLS tests: 341 cases.
- **Max points for parents (branch claude/project-thread-kfml1r):** see Conventions. No database
  changes.
- **Inviting an adult twice (branch claude/project-thread-l221vx):** a second invite before the first
  was accepted deleted the invited user, so no link worked. `invite-parent` now keeps the user and only
  sends the email again. Family shows who has not joined yet (`list_parent_invites()`, migration
  `parent_invites`) with "Skicka ny inbjudan" (`member_id`) and "Ta bort inbjudan" (`action: "remove"`).
  RLS tests: 346 cases.
- **Sections of the day (branch claude/project-thread-anq0oh):** see "Time of day" in Conventions;
  migration `task_day_part` (existing tasks start in "Under dagen"). RLS tests: 351 cases.
- **Later (PLAN.md section 9):** direct Instagram import, AI recipe parsing, the real kids'
  design, login for the younger child (already supported), scheduled Drive import (pg_cron;
  `drive-import` accepts the secret key + `household_id`).
- **Infrastructure notes:**
  - Supabase project: region eu-north-1 (Stockholm), Postgres 17, free tier.
  - `SUPABASE_ACCESS_TOKEN` is a project-scoped token with only: Project settings (read),
    Migrations (read/write), Database config (read), Connection pooling (read),
    Edge Functions (read/write). Permissions cannot be changed after creation; if a
    deploy fails with a permission error, create a new token and replace the secret.
  - `supabase link` warns that the token cannot read secret API keys. Expected and harmless.
  - Auth emails are sent through custom SMTP (Resend, `smtp.resend.com:465`) with a
    Fammis-only API key that has sending access only. The Resend free-tier quota
    (100/day, 3,000/month) is shared with another app. Email templates are still
    Supabase's English defaults.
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
