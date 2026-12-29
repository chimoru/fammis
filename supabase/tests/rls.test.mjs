// RLS tests: applies all migrations to an in-memory Postgres (PGlite) with a
// minimal stand-in for Supabase's auth schema and roles, then checks what
// parents, children, other households and anonymous users can do.
// Run with: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'

const migrationsDir = new URL('../migrations/', import.meta.url)
const migrationFiles = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
const db = new PGlite()

// Minimal stand-in for the Supabase environment.
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id), name text not null, owner uuid
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language plpgsql as $$
    declare parts text[];
    begin
      parts := string_to_array(name, '/');
      return parts[1:array_length(parts, 1) - 1];
    end;
  $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant all on storage.objects, storage.buckets to service_role;

  create publication supabase_realtime;

  -- pg_net stand-in: records the HTTP requests instead of sending them.
  create schema extensions;
  create schema net;
  create table net._test_requests (id bigserial primary key, url text, body jsonb, headers jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
    headers jsonb default '{}', timeout_milliseconds integer default 5000)
  returns bigint language sql as $$
    insert into net._test_requests (url, body, headers) values (url, body, headers) returning id
  $$;
`)
for (const file of migrationFiles) {
  const sql = readFileSync(new URL(file, migrationsDir), 'utf8')
    // PGlite has no pg_net; the stand-in above is used instead.
    .replace(/create extension if not exists pg_net[^;]*;/gi, '-- pg_net stubbed in tests')
  await db.exec(sql)
  console.log(`Applied ${file}`)
}
console.log('')

const uA = '00000000-0000-0000-0000-00000000000a'
const uB = '00000000-0000-0000-0000-00000000000b'
const uC = '00000000-0000-0000-0000-00000000000c'
const uKid = '00000000-0000-0000-0000-0000000000dd'
await db.exec(`insert into auth.users (id) values ('${uA}'), ('${uB}'), ('${uC}'), ('${uKid}')`)
await db.exec(`update auth.users set email_confirmed_at = now()`)

let failures = 0
async function as(role, uid, sql) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`)
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
    const res = await tx.query(sql)
    return res
  })
}
async function expectOk(name, role, uid, sql, check) {
  try {
    const res = await as(role, uid, sql)
    const ok = check ? check(res) : true
    report(name, ok, ok ? '' : `got ${JSON.stringify(res.rows)} (affected ${res.affectedRows})`)
    return res
  } catch (e) {
    report(name, false, e.message)
  }
}
async function expectError(name, role, uid, sql) {
  try {
    const res = await as(role, uid, sql)
    report(name, false, `no error, rows ${JSON.stringify(res.rows)}`)
  } catch (e) {
    report(name, true, `(${e.message})`)
  }
}
function report(name, ok, detail) {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${detail}`)
}
const rows = (n) => (r) => r.rows.length === n
const affected = (n) => (r) => r.affectedRows === n

// --- create_household
const hA = (await expectOk('A creates household', 'authenticated', uA,
  `select public.create_household('Hushåll A', 'Förälder 1') as id`)).rows[0].id
await expectError('A cannot create a second household', 'authenticated', uA,
  `select public.create_household('X', 'Y')`)
const hB = (await expectOk('B creates household', 'authenticated', uB,
  `select public.create_household('Hushåll B', 'Förälder 2') as id`)).rows[0].id
await expectError('anon cannot call create_household', 'anon', null,
  `select public.create_household('X', 'Y')`)

// --- inserts
await expectOk('A adds child in own household', 'authenticated', uA,
  `insert into public.members (household_id, display_name, role) values ('${hA}', 'Barn 1', 'child')`, affected(1))
await expectError('A cannot add child to B household', 'authenticated', uA,
  `insert into public.members (household_id, display_name, role) values ('${hB}', 'Barn X', 'child')`)
await expectError('A cannot add a parent member', 'authenticated', uA,
  `insert into public.members (household_id, display_name, role) values ('${hA}', 'Förälder X', 'parent')`)
await expectError('A cannot set user_id on insert', 'authenticated', uA,
  `insert into public.members (household_id, display_name, role, user_id) values ('${hA}', 'Barn X', 'child', '${uC}')`)
await expectError('Empty name rejected', 'authenticated', uA,
  `insert into public.members (household_id, display_name, role) values ('${hA}', '  ', 'child')`)
await expectError('Invalid color rejected', 'authenticated', uA,
  `insert into public.members (household_id, display_name, role, color) values ('${hA}', 'Barn X', 'child', 'red')`)

// --- selects
await expectOk('A sees only own household members (2)', 'authenticated', uA,
  `select * from public.members`, rows(2))
await expectOk('A sees only own household (1)', 'authenticated', uA,
  `select * from public.households`, (r) => r.rows.length === 1 && r.rows[0].id === hA)
await expectOk('B sees only own household members (1)', 'authenticated', uB,
  `select * from public.members`, rows(1))
await expectOk('User without household sees nothing', 'authenticated', uC,
  `select * from public.members`, rows(0))
await expectError('anon cannot read members', 'anon', null, `select * from public.members`)
await expectError('anon cannot read households', 'anon', null, `select * from public.households`)

// --- updates
await expectOk('A renames own child', 'authenticated', uA,
  `update public.members set display_name = 'Barn 1b', avatar_emoji = '🦊', color = '#ff8800' where display_name = 'Barn 1'`, affected(1))
await expectOk('A cannot update B members (0 rows)', 'authenticated', uA,
  `update public.members set display_name = 'Hack' where household_id = '${hB}'`, affected(0))
await expectError('A cannot change role', 'authenticated', uA,
  `update public.members set role = 'parent' where display_name = 'Barn 1b'`)
await expectError('A cannot change user_id', 'authenticated', uA,
  `update public.members set user_id = '${uC}' where display_name = 'Barn 1b'`)
await expectError('A cannot move member to other household', 'authenticated', uA,
  `update public.members set household_id = '${hB}' where display_name = 'Barn 1b'`)
await expectOk('A renames own household', 'authenticated', uA,
  `update public.households set name = 'Hushåll A2' where id = '${hA}'`, affected(1))
await expectOk('A cannot rename B household (0 rows)', 'authenticated', uA,
  `update public.households set name = 'Hack' where id = '${hB}'`, affected(0))
await expectError('A cannot delete households', 'authenticated', uA,
  `delete from public.households where id = '${hA}'`)

// --- kid with login (created server-side, as an Edge Function would)
await db.exec(`insert into public.members (household_id, user_id, display_name, role)
  values ('${hA}', '${uKid}', 'Barn 2', 'child')`)
await expectOk('Kid sees own household members (3)', 'authenticated', uKid,
  `select display_name, avatar_emoji from public.members`, rows(3))
await expectError('Kid cannot add members', 'authenticated', uKid,
  `insert into public.members (household_id, display_name, role) values ('${hA}', 'Barn X', 'child')`)
await expectOk('Kid cannot update members (0 rows)', 'authenticated', uKid,
  `update public.members set display_name = 'Hack'`, affected(0))
await expectOk('Kid cannot delete members (0 rows)', 'authenticated', uKid,
  `delete from public.members`, affected(0))
await expectOk('Kid cannot rename household (0 rows)', 'authenticated', uKid,
  `update public.households set name = 'Hack'`, affected(0))
await expectError('Kid cannot create a household', 'authenticated', uKid,
  `select public.create_household('X', 'Y')`)
await expectOk('is_parent() false for kid', 'authenticated', uKid,
  `select public.is_parent() as p`, (r) => r.rows[0].p === false)
await expectOk('is_parent() true for parent', 'authenticated', uA,
  `select public.is_parent() as p`, (r) => r.rows[0].p === true)

// --- deletes
await expectOk('A cannot delete a parent (0 rows)', 'authenticated', uA,
  `delete from public.members where role = 'parent'`, affected(0))
await expectOk('A cannot delete a child with login (0 rows)', 'authenticated', uA,
  `delete from public.members where user_id = '${uKid}'`, affected(0))
await expectOk('A deletes own child without login', 'authenticated', uA,
  `delete from public.members where display_name = 'Barn 1b'`, affected(1))
await expectOk('B cannot delete A members (0 rows)', 'authenticated', uB,
  `delete from public.members`, affected(0))

// --- service role (Edge Functions)
await expectOk('service_role can insert a parent member', 'service_role', null,
  `insert into public.members (household_id, user_id, display_name, role) values ('${hA}', '${uC}', 'Förälder 3', 'parent')`, affected(1))
await expectOk('Invited parent sees household', 'authenticated', uC,
  `select * from public.members`, rows(3))

// ===========================================================================
// Phase 2: recipes, ingredients, ratings, pantry staples, recipe images
// ===========================================================================
console.log('\n--- Phase 2: recipes ---')
const kidMemberId = (await db.query(`select id from public.members where user_id = '${uKid}'`)).rows[0].id
const bMemberId = (await db.query(`select id from public.members where user_id = '${uB}'`)).rows[0].id
const aMemberId = (await db.query(`select id from public.members where user_id = '${uA}'`)).rows[0].id

// Test recipe from PLAN.md, appendix A.
const recipeJson = JSON.stringify({
  title: 'Kinesisk färspanna',
  source_url: 'https://www.coop.se/recept/kinesisk-farspanna/',
  servings: 4,
  time_minutes: 25,
  steps: ['Hetta upp oljan och bryn färsen.', 'Tillsätt vitlök …'],
  tags: ['vardag', 'middag', 'köttfärs'],
  status: 'published',
}).replaceAll("'", "''")
const ingredientsJson = JSON.stringify([
  { amount: 500, unit: 'g', name: 'köttfärs', note: null, group_name: null },
  { amount: 2, unit: 'klyfta', name: 'vitlök', note: 'rivna', group_name: null },
  { amount: 200, unit: 'g', name: 'vitkål', note: 'eller salladskål', group_name: null },
  { amount: null, unit: null, name: 'färsk persilja', note: null, group_name: 'Garnering' },
]).replaceAll("'", "''")

const rA = (await expectOk('A saves recipe via save_recipe', 'authenticated', uA,
  `select public.save_recipe('${recipeJson}'::jsonb, '${ingredientsJson}'::jsonb) as id`)).rows[0].id
await expectOk('Recipe stored with 4 ingredients in order', 'authenticated', uA,
  `select position, amount, name, group_name from public.recipe_ingredients where recipe_id = '${rA}' order by position`,
  (r) => r.rows.length === 4 && r.rows[0].name === 'köttfärs' && r.rows[3].amount === null && r.rows[3].group_name === 'Garnering')
await expectOk('Recipe has household, creator and status', 'authenticated', uA,
  `select household_id, created_by, status, tags from public.recipes where id = '${rA}'`,
  (r) => r.rows[0].household_id === hA && r.rows[0].created_by === aMemberId && r.rows[0].status === 'published' && r.rows[0].tags.length === 3)

await expectOk('A updates recipe and replaces ingredients', 'authenticated', uA,
  `select public.save_recipe(('{"id":"${rA}","title":"Kinesisk färspanna","servings":4,"steps":[],"tags":["vardag"]}')::jsonb,
     '[{"amount":500,"unit":"g","name":"köttfärs"},{"amount":1,"unit":"st","name":"lök"}]'::jsonb) as id`,
  (r) => r.rows[0].id === rA)
await expectOk('Old ingredients replaced (2 left)', 'authenticated', uA,
  `select * from public.recipe_ingredients where recipe_id = '${rA}'`, rows(2))
await expectOk('Status kept when not sent on update', 'authenticated', uA,
  `select status from public.recipes where id = '${rA}'`, (r) => r.rows[0].status === 'published')

await expectError('B cannot update A recipe via save_recipe', 'authenticated', uB,
  `select public.save_recipe('{"id":"${rA}","title":"Hack"}'::jsonb, '[]'::jsonb)`)
await expectError('Kid cannot save recipes', 'authenticated', uKid,
  `select public.save_recipe('{"title":"Barnrecept"}'::jsonb, '[]'::jsonb)`)
await expectError('anon cannot call save_recipe', 'anon', null,
  `select public.save_recipe('{"title":"X"}'::jsonb, '[]'::jsonb)`)
await expectError('A cannot insert recipe into B household', 'authenticated', uA,
  `insert into public.recipes (household_id, title) values ('${hB}', 'Hack')`)
await expectError('A cannot move recipe to B household', 'authenticated', uA,
  `update public.recipes set household_id = '${hB}' where id = '${rA}'`)
await expectOk('A sets image_path', 'authenticated', uA,
  `update public.recipes set image_path = '${hA}/${rA}.webp' where id = '${rA}'`, affected(1))

// Ratings
await expectOk('A rates recipe for a child', 'authenticated', uA,
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by) values ('${rA}', '${kidMemberId}', 4, '${aMemberId}')`, affected(1))
await expectOk('A changes the rating (upsert)', 'authenticated', uA,
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by) values ('${rA}', '${kidMemberId}', 5, '${aMemberId}')
   on conflict (recipe_id, member_id) do update set rating = excluded.rating, rated_by = excluded.rated_by`, affected(1))
await expectOk('A rates for self', 'authenticated', uA,
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by) values ('${rA}', '${aMemberId}', 3, '${aMemberId}')`, affected(1))
await expectError('A cannot rate for member of B household', 'authenticated', uA,
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by) values ('${rA}', '${bMemberId}', 3, '${aMemberId}')`)
await expectOk('Remove own rating', 'authenticated', uA,
  `delete from public.recipe_ratings where recipe_id = '${rA}' and member_id = '${aMemberId}'`, affected(1))
await expectError('rated_by must be the caller', 'authenticated', uA,
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by) values ('${rA}', '${aMemberId}', 3, '${kidMemberId}')`)
await expectOk('A rates for self again', 'authenticated', uA,
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by) values ('${rA}', '${aMemberId}', 3, '${aMemberId}')`, affected(1))
// supabase-js upsert() sends INSERT ... ON CONFLICT DO UPDATE SET <all sent columns>.
const upsertRating = (memberId, rating, ratedBy, recipeId = rA) =>
  `insert into public.recipe_ratings (recipe_id, member_id, rating, rated_by)
   values ('${recipeId}', '${memberId}', ${rating}, '${ratedBy}')
   on conflict (recipe_id, member_id) do update set
     recipe_id = excluded.recipe_id, member_id = excluded.member_id,
     rating = excluded.rating, rated_by = excluded.rated_by`
await expectOk('supabase-js upsert: change existing rating', 'authenticated', uA,
  upsertRating(kidMemberId, 2, aMemberId), affected(1))
await expectOk('supabase-js upsert: rating was changed', 'authenticated', uA,
  `select rating from public.recipe_ratings where recipe_id = '${rA}' and member_id = '${kidMemberId}'`,
  (r) => r.rows[0]?.rating === 2)
const rB = (await expectOk('B saves own recipe', 'authenticated', uB,
  `select public.save_recipe('{"title":"B-recept","status":"published"}'::jsonb, '[]'::jsonb) as id`)).rows[0].id
await expectError('Cannot move rating to member of B household', 'authenticated', uA,
  `update public.recipe_ratings set member_id = '${bMemberId}' where recipe_id = '${rA}' and member_id = '${kidMemberId}'`)
await expectError('Cannot move rating to recipe of B household', 'authenticated', uA,
  `update public.recipe_ratings set recipe_id = '${rB}' where recipe_id = '${rA}' and member_id = '${kidMemberId}'`)
await expectError('Cannot upsert rating with someone else as rated_by', 'authenticated', uA,
  upsertRating(kidMemberId, 4, kidMemberId))
await expectError('Rating must be 1-5', 'authenticated', uA,
  `update public.recipe_ratings set rating = 6 where member_id = '${aMemberId}'`)

// Pantry staples
await expectOk('A adds pantry staple', 'authenticated', uA,
  `insert into public.pantry_staples (household_id, name) values ('${hA}', 'Salt')`, affected(1))
await expectError('Duplicate staple (case/space) rejected', 'authenticated', uA,
  `insert into public.pantry_staples (household_id, name) values ('${hA}', ' salt ')`)
await expectError('A cannot add staple to B household', 'authenticated', uA,
  `insert into public.pantry_staples (household_id, name) values ('${hB}', 'Peppar')`)

// Isolation: other household, kids and anon see nothing
for (const table of ['recipes', 'recipe_ingredients', 'recipe_ratings', 'pantry_staples']) {
  // B has its own recipe by now, so only count rows that belong to household A.
  const aRows = table === 'recipes' ? `household_id = '${hA}'`
    : table === 'pantry_staples' ? `household_id = '${hA}'`
    : `recipe_id = '${rA}'`
  await expectOk(`B sees no A rows in ${table}`, 'authenticated', uB, `select * from public.${table} where ${aRows}`, rows(0))
  await expectOk(`Kid sees 0 rows in ${table}`, 'authenticated', uKid, `select * from public.${table}`, rows(0))
  await expectError(`anon cannot read ${table}`, 'anon', null, `select * from public.${table}`)
}
await expectError('Kid cannot add pantry staple', 'authenticated', uKid,
  `insert into public.pantry_staples (household_id, name) values ('${hA}', 'Godis')`)
await expectOk('Kid cannot delete recipes (0 rows)', 'authenticated', uKid,
  `delete from public.recipes`, affected(0))

// Storage: recipe images
await expectOk('Bucket recipe-images exists and is private', 'service_role', null,
  `select public from storage.buckets where id = 'recipe-images'`, (r) => r.rows[0]?.public === false)
await expectOk('A uploads image to own household folder', 'authenticated', uA,
  `insert into storage.objects (bucket_id, name) values ('recipe-images', '${hA}/${rA}.webp')`, affected(1))
await expectError('A cannot upload to B household folder', 'authenticated', uA,
  `insert into storage.objects (bucket_id, name) values ('recipe-images', '${hB}/x.webp')`)
await expectError('Kid cannot upload images', 'authenticated', uKid,
  `insert into storage.objects (bucket_id, name) values ('recipe-images', '${hA}/kid.webp')`)
await expectOk('A sees own image', 'authenticated', uA,
  `select * from storage.objects where bucket_id = 'recipe-images'`, rows(1))
await expectOk('B sees no A images', 'authenticated', uB,
  `select * from storage.objects where bucket_id = 'recipe-images'`, rows(0))
await expectOk('Kid sees no images', 'authenticated', uKid,
  `select * from storage.objects where bucket_id = 'recipe-images'`, rows(0))
await expectOk('A deletes own image', 'authenticated', uA,
  `delete from storage.objects where name = '${hA}/${rA}.webp'`, affected(1))

// Deleting a recipe removes its ingredients and ratings
await expectOk('A deletes recipe', 'authenticated', uA,
  `delete from public.recipes where id = '${rA}'`, affected(1))
await expectOk('Ingredients and ratings cascade-deleted', 'service_role', null,
  `select (select count(*) from public.recipe_ingredients where recipe_id = '${rA}')::int
        + (select count(*) from public.recipe_ratings where recipe_id = '${rA}')::int as n`,
  (r) => r.rows[0].n === 0)

// ===========================================================================
// Phase 3: meal plan and shopping lists
// ===========================================================================
console.log('\n--- Phase 3: meal plan and shopping lists ---')
const rA2 = (await expectOk('A saves a recipe for planning', 'authenticated', uA,
  `select public.save_recipe('{"title":"Pannkakor","servings":4,"status":"published"}'::jsonb,
     '[{"amount":3,"unit":"dl","name":"mjölk"},{"amount":1,"unit":"tsk","name":"salt"}]'::jsonb) as id`)).rows[0].id

// supabase-js upsert(onConflict: 'household_id,date') sends exactly this:
const upsertEntry = (householdId, date, recipeId, freeText, servings) =>
  `insert into public.meal_plan_entries (household_id, date, recipe_id, free_text, servings)
   values ('${householdId}', '${date}', ${recipeId ? `'${recipeId}'` : 'null'}, ${freeText ? `'${freeText}'` : 'null'}, ${servings ?? 'null'})
   on conflict (household_id, date) do update set
     household_id = excluded.household_id, date = excluded.date, recipe_id = excluded.recipe_id,
     free_text = excluded.free_text, servings = excluded.servings`

await expectOk('A plans a recipe (upsert, new day)', 'authenticated', uA,
  upsertEntry(hA, '2026-12-21', rA2, null, 6), affected(1))
await expectOk('A replaces the day with free text (upsert, same day)', 'authenticated', uA,
  upsertEntry(hA, '2026-12-21', null, 'Rester', null), affected(1))
await expectOk('Day now holds the free text', 'authenticated', uA,
  `select recipe_id, free_text from public.meal_plan_entries where date = '2026-12-21'`,
  (r) => r.rows.length === 1 && r.rows[0].recipe_id === null && r.rows[0].free_text === 'Rester')
await expectOk('A plans the recipe on another day', 'authenticated', uA,
  upsertEntry(hA, '2026-12-22', rA2, null, 2), affected(1))
// Moving a dinner in the week plan: supabase-js upserts all affected days in one
// statement; an empty day becomes a row without content.
const upsertDays = (householdId, days) =>
  `insert into public.meal_plan_entries (household_id, date, recipe_id, free_text, servings)
   values ${days.map(([date, recipeId, freeText]) =>
     `('${householdId}', '${date}', ${recipeId ? `'${recipeId}'::uuid` : 'null'}, ${freeText ? `'${freeText}'` : 'null'}, ${recipeId ? 2 : 'null'})`).join(', ')}
   on conflict (household_id, date) do update set
     household_id = excluded.household_id, date = excluded.date, recipe_id = excluded.recipe_id,
     free_text = excluded.free_text, servings = excluded.servings`
await expectOk('A moves a dinner two days, the others shift (one upsert)', 'authenticated', uA,
  upsertDays(hA, [['2026-12-21', rA2, null], ['2026-12-22', null, null], ['2026-12-23', null, 'Rester']]), affected(3))
await expectOk('The dinners are on their new days', 'authenticated', uA,
  `select recipe_id, free_text from public.meal_plan_entries order by date`,
  (r) => r.rows.length === 3 && r.rows[0].recipe_id === rA2 && r.rows[1].recipe_id === null
    && r.rows[1].free_text === null && r.rows[2].free_text === 'Rester')
await expectOk('A moves it back', 'authenticated', uA,
  upsertDays(hA, [['2026-12-21', null, 'Rester'], ['2026-12-22', rA2, null], ['2026-12-23', null, null]]), affected(3))
await expectError('B cannot move the dinners of A', 'authenticated', uB,
  upsertDays(hA, [['2026-12-21', null, 'Hack'], ['2026-12-22', null, null]]))
await expectOk('A empties a day by its date', 'authenticated', uA,
  `delete from public.meal_plan_entries where date = '2026-12-23'`, affected(1))
await expectError('A cannot plan a recipe of household B', 'authenticated', uA,
  upsertEntry(hA, '2026-12-23', rB, null, 4))
await expectError('A cannot add plan entry to household B', 'authenticated', uA,
  upsertEntry(hB, '2026-12-23', null, 'Hack', null))
await expectError('Recipe and free text on the same day rejected', 'authenticated', uA,
  upsertEntry(hA, '2026-12-24', rA2, 'Pizza', 4))
await expectError('Kid cannot plan dinners', 'authenticated', uKid,
  upsertEntry(hA, '2026-12-25', null, 'Godis', null))

// Shopping lists
const itemsJson = JSON.stringify([
  { name: 'mjölk', amount: 1.5, unit: 'l', note: null },
  { name: 'ägg', amount: 6, unit: 'st', note: null },
  { name: 'salt', amount: null, unit: null, note: null },
])
const listA = (await expectOk('A creates shopping list via RPC', 'authenticated', uA,
  `select public.create_shopping_list('2026-12-21', 'Vecka 52', '${itemsJson}'::jsonb) as id`)).rows[0].id
await expectOk('List has 3 plan items in order', 'authenticated', uA,
  `select name, source, position from public.shopping_list_items where list_id = '${listA}' order by position`,
  (r) => r.rows.length === 3 && r.rows.every((x, i) => x.source === 'plan' && x.position === i) && r.rows[0].name === 'mjölk')
const usedIn = [{ recipe_id: rA, title: 'Pannkakor', date: '2026-12-22', amount: 6, unit: 'dl' }]
const usedList = (await expectOk('A creates a list with used_in', 'authenticated', uA,
  `select public.create_shopping_list('2026-12-21', 'Med recept', '${JSON.stringify([
    { name: 'mjölk', amount: 6, unit: 'dl', note: null, used_in: usedIn },
    { name: 'salt', amount: null, unit: null, note: null, used_in: null },
  ])}'::jsonb) as id`)).rows[0].id
await expectOk('used_in is saved, null without recipes', 'authenticated', uA,
  `select used_in from public.shopping_list_items where list_id = '${usedList}' order by position`,
  (r) => r.rows.length === 2 && r.rows[0].used_in[0].title === 'Pannkakor' && r.rows[1].used_in === null)
await expectOk('Items sent without used_in still work', 'authenticated', uA,
  `select used_in from public.shopping_list_items where list_id = '${listA}'`,
  (r) => r.rows.length === 3 && r.rows.every((x) => x.used_in === null))
await expectError('used_in must be an array', 'authenticated', uA,
  `insert into public.shopping_list_items (list_id, name, used_in) values ('${usedList}', 'x', '{}'::jsonb)`)
await expectError('used_in cannot be changed', 'authenticated', uA,
  `update public.shopping_list_items set used_in = null where list_id = '${usedList}'`)
await expectOk('A deletes the list with used_in', 'authenticated', uA,
  `delete from public.shopping_lists where id = '${usedList}'`, affected(1))
await expectOk('A checks an item', 'authenticated', uA,
  `update public.shopping_list_items set checked = true where list_id = '${listA}' and name = 'ägg'`, affected(1))
await expectOk('A adds own item', 'authenticated', uA,
  `insert into public.shopping_list_items (list_id, name, source, position) values ('${listA}', 'kaffe', 'manual', 3)`, affected(1))
await expectError('A cannot move item to another list', 'authenticated', uA,
  `update public.shopping_list_items set list_id = gen_random_uuid() where list_id = '${listA}'`)
await expectError('Kid cannot create shopping lists', 'authenticated', uKid,
  `select public.create_shopping_list('2026-12-21', 'X', '[]'::jsonb)`)
await expectError('Kid cannot add items to A list', 'authenticated', uKid,
  `insert into public.shopping_list_items (list_id, name) values ('${listA}', 'godis')`)
await expectError('B cannot add items to A list', 'authenticated', uB,
  `insert into public.shopping_list_items (list_id, name) values ('${listA}', 'hack')`)
await expectOk('B cannot check A items (0 rows)', 'authenticated', uB,
  `update public.shopping_list_items set checked = false`, affected(0))

for (const table of ['meal_plan_entries', 'shopping_lists', 'shopping_list_items']) {
  await expectOk(`B sees nothing of A in ${table}`, 'authenticated', uB, `select * from public.${table}`, rows(0))
  await expectOk(`Kid sees 0 rows in ${table}`, 'authenticated', uKid, `select * from public.${table}`, rows(0))
  await expectError(`anon cannot read ${table}`, 'anon', null, `select * from public.${table}`)
}

await expectOk('shopping_list_items is in the realtime publication', 'service_role', null,
  `select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'shopping_list_items'`, rows(1))

// Deleting a planned recipe empties the day instead of failing.
await expectOk('A deletes a planned recipe', 'authenticated', uA,
  `delete from public.recipes where id = '${rA2}'`, affected(1))
await expectOk('Planned day kept, recipe cleared', 'authenticated', uA,
  `select recipe_id from public.meal_plan_entries where date = '2026-12-22'`,
  (r) => r.rows.length === 1 && r.rows[0].recipe_id === null)
await expectOk('A deletes the shopping list', 'authenticated', uA,
  `delete from public.shopping_lists where id = '${listA}'`, affected(1))
await expectOk('List items cascade-deleted', 'service_role', null,
  `select * from public.shopping_list_items where list_id = '${listA}'`, rows(0))

// ===========================================================================
// Phase 4: kid login secrets and kids' devices
// ===========================================================================
console.log('\n--- Phase 4: kid login and devices ---')
// Edge Functions (service role) create these rows.
await expectOk('service_role stores a PIN hash', 'service_role', null,
  `insert into public.member_secrets (member_id, pin_hash) values ('${kidMemberId}', 'pbkdf2$test')`, affected(1))
const sharedDevice = (await expectOk('service_role registers a shared device', 'service_role', null,
  `insert into public.kid_devices (household_id, token_hash, name) values ('${hA}', 'hash-shared', 'Delad iPad') returning id`)).rows[0].id
const singleDevice = (await expectOk('service_role registers a single-child device', 'service_role', null,
  `insert into public.kid_devices (household_id, token_hash, name, member_id) values ('${hA}', 'hash-single', 'Barnets iPad', '${kidMemberId}') returning id`)).rows[0].id

// Nobody but the service role touches the secret tables.
for (const table of ['member_secrets', 'kid_devices']) {
  await expectError(`Parent cannot read ${table}`, 'authenticated', uA, `select * from public.${table}`)
  await expectError(`Kid cannot read ${table}`, 'authenticated', uKid, `select * from public.${table}`)
  await expectError(`anon cannot read ${table}`, 'anon', null, `select * from public.${table}`)
}
await expectError('Parent cannot write PIN hashes', 'authenticated', uA,
  `insert into public.member_secrets (member_id, pin_hash) values ('${aMemberId}', 'x')`)
await expectError('Kid cannot reset own lock', 'authenticated', uKid,
  `update public.member_secrets set failed_attempts = 0`)
await expectError('Parent cannot insert devices directly', 'authenticated', uA,
  `insert into public.kid_devices (household_id, token_hash, name) values ('${hA}', 'x', 'X')`)

// list_kid_logins
await expectOk('Parent sees login status of own children', 'authenticated', uA,
  `select * from public.list_kid_logins()`,
  (r) => r.rows.length === 1 && r.rows[0].member_id === kidMemberId && r.rows[0].has_login === true && r.rows[0].has_pin === true && r.rows[0].locked_until === null)
await expectOk('No PIN hash column is exposed', 'authenticated', uA,
  `select * from public.list_kid_logins()`, (r) => !('pin_hash' in r.rows[0]))
await db.exec(`update public.member_secrets set locked_until = now() + interval '5 minutes' where member_id = '${kidMemberId}'`)
await expectOk('Lock time is shown while locked', 'authenticated', uA,
  `select locked_until from public.list_kid_logins()`, (r) => r.rows[0].locked_until !== null)
await expectOk('Kid gets no login list', 'authenticated', uKid, `select * from public.list_kid_logins()`, rows(0))
await expectOk('Other household gets nothing of A', 'authenticated', uB, `select * from public.list_kid_logins()`, rows(0))
await expectError('anon cannot call list_kid_logins', 'anon', null, `select * from public.list_kid_logins()`)

// list_kid_devices / revoke_kid_device
await expectOk('Parent lists own active devices (2)', 'authenticated', uA,
  `select * from public.list_kid_devices()`, (r) => r.rows.length === 2 && !('token_hash' in r.rows[0]))
await expectOk('Kid lists no devices', 'authenticated', uKid, `select * from public.list_kid_devices()`, rows(0))
await expectOk('B lists no A devices', 'authenticated', uB, `select * from public.list_kid_devices()`, rows(0))
await expectOk('B cannot revoke A device', 'authenticated', uB,
  `select public.revoke_kid_device('${sharedDevice}') as ok`, (r) => r.rows[0].ok === false)
await expectError('Kid cannot revoke devices', 'authenticated', uKid,
  `select public.revoke_kid_device('${sharedDevice}')`)
await expectError('anon cannot revoke devices', 'anon', null,
  `select public.revoke_kid_device('${sharedDevice}')`)
await expectOk('Parent revokes own device', 'authenticated', uA,
  `select public.revoke_kid_device('${sharedDevice}') as ok`, (r) => r.rows[0].ok === true)
await expectOk('Revoked device is no longer listed', 'authenticated', uA,
  `select id from public.list_kid_devices()`, (r) => r.rows.length === 1 && r.rows[0].id === singleDevice)
await expectOk('Revoking twice returns false', 'authenticated', uA,
  `select public.revoke_kid_device('${sharedDevice}') as ok`, (r) => r.rows[0].ok === false)

// Kid with login still sees no food data (PLAN.md section 6).
for (const table of ['recipes', 'recipe_ingredients', 'recipe_ratings', 'pantry_staples', 'meal_plan_entries', 'shopping_lists', 'shopping_list_items']) {
  await expectOk(`Logged-in kid sees 0 rows in ${table}`, 'authenticated', uKid, `select * from public.${table}`, rows(0))
}

// Removing a child removes its secrets and its single-child device.
await expectOk('Deleting the kid member cascades', 'service_role', null,
  `delete from public.members where id = '${kidMemberId}'`, affected(1))
await expectOk('Secrets and device gone with the member', 'service_role', null,
  `select (select count(*) from public.member_secrets where member_id = '${kidMemberId}')::int
        + (select count(*) from public.kid_devices where id = '${singleDevice}')::int as n`,
  (r) => r.rows[0].n === 0)

// ===========================================================================
// Phase 5: tasks, instances, points and allowance
// ===========================================================================
console.log('\n--- Phase 5: tasks and allowance ---')
const uKid2 = '00000000-0000-0000-0000-0000000000e2'
const uKid3 = '00000000-0000-0000-0000-0000000000e3'
await db.exec(`insert into auth.users (id) values ('${uKid2}'), ('${uKid3}')`)
const kid2 = (await db.query(`insert into public.members (household_id, user_id, display_name, role)
  values ('${hA}', '${uKid2}', 'Barn 2', 'child') returning id`)).rows[0].id
const kid3 = (await db.query(`insert into public.members (household_id, user_id, display_name, role)
  values ('${hA}', '${uKid3}', 'Barn 3', 'child') returning id`)).rows[0].id
const dkey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))
const today = dkey((await db.query(`select public.stockholm_today() as d`)).rows[0].d)
const monday = dkey((await db.query(`select date_trunc('week', public.stockholm_today())::date as d`)).rows[0].d)
const sunday = dkey((await db.query(`select (date_trunc('week', public.stockholm_today())::date + 6) as d`)).rows[0].d)
const lastMonday = dkey((await db.query(`select (date_trunc('week', public.stockholm_today())::date - 7) as d`)).rows[0].d)
console.log(`(today ${today}, week ${monday}..${sunday})`)

const insertTask = (memberId, title, recurrence, extra = '') =>
  `insert into public.tasks (household_id, member_id, title, emoji, points, recurrence, created_by${extra ? ', ' + extra.split('=')[0] : ''})
   values ('${hA}', '${memberId}', '${title}', '⭐', 10, '${recurrence}', '${aMemberId}'${extra ? ', ' + extra.split('=')[1] : ''}) returning id`
const dailyTask = (await expectOk('Parent creates a daily task', 'authenticated', uA, insertTask(kid2, 'Bädda sängen', 'daily'))).rows[0].id
const weeklyTask = (await expectOk('Parent creates a weekly task', 'authenticated', uA, insertTask(kid2, 'Städa rummet', 'weekly'))).rows[0].id
const onceTask = (await expectOk('Parent creates a one-off task today', 'authenticated', uA,
  insertTask(kid2, 'Hjälpa till', 'once', `once_date='${today}'`))).rows[0].id
const kid3Task = (await expectOk('Parent creates a task for a sibling', 'authenticated', uA, insertTask(kid3, 'Duka', 'daily'))).rows[0].id
await expectError('Kid cannot create tasks', 'authenticated', uKid2, insertTask(kid2, 'Godis', 'daily'))
await expectError('Task for a parent member rejected', 'authenticated', uA, insertTask(aMemberId, 'X', 'daily'))
await expectError('One-off task needs a date', 'authenticated', uA, insertTask(kid2, 'X', 'once'))
await expectError('Weekday must be 1-7', 'authenticated', uA,
  insertTask(kid2, 'X', 'daily', `weekdays='{0,8}'`))
await expectError('Parent cannot delete tasks (history)', 'authenticated', uA,
  `delete from public.tasks where id = '${dailyTask}'`)

// Pretend the tasks were created a month ago so the whole week is generated.
await db.exec(`update public.tasks set created_at = now() - interval '30 days'`)

await expectOk('ensure_task_instances creates the week (7+1+1+7)', 'authenticated', uA,
  `select public.ensure_task_instances('${today}') as n`, (r) => r.rows[0].n === 16)
await expectOk('ensure_task_instances is idempotent', 'authenticated', uA,
  `select public.ensure_task_instances('${monday}') as n`, (r) => r.rows[0].n === 0)
await expectOk('Weekly task is due on Sunday', 'authenticated', uA,
  `select due_date from public.task_instances where task_id = '${weeklyTask}'`,
  (r) => r.rows.length === 1 && dkey(r.rows[0].due_date) === sunday)
await expectOk('Kid ensure adds nothing new', 'authenticated', uKid2,
  `select public.ensure_task_instances('${monday}') as n`, (r) => r.rows[0].n === 0)
await expectOk('Kid sees only own instances (9)', 'authenticated', uKid2,
  `select * from public.task_instances`, rows(9))
await expectOk('Kid sees only own tasks (3)', 'authenticated', uKid2, `select * from public.tasks`, rows(3))
await expectOk('Other household sees no tasks', 'authenticated', uB, `select * from public.tasks`, rows(0))
await expectOk('Other household ensure creates nothing for A', 'authenticated', uB,
  `select public.ensure_task_instances('${monday}') as n`, (r) => r.rows[0].n === 0)

const inst = async (taskId, date) =>
  (await db.query(`select id from public.task_instances where task_id = '${taskId}' and due_date = '${date}'`)).rows[0]?.id
const todayDaily = await inst(dailyTask, today)
const otherDay = (await db.query(`select id from public.task_instances where task_id = '${dailyTask}' and due_date <> '${today}' limit 1`)).rows[0].id
const weeklyInst = await inst(weeklyTask, sunday)
const onceInst = await inst(onceTask, today)
const kid3Today = await inst(kid3Task, today)

// Child: complete / undo
await expectOk('Kid completes today\'s task', 'authenticated', uKid2, `select public.complete_task('${todayDaily}')`)
await expectOk('Status is pending', 'authenticated', uKid2,
  `select status, completed_at from public.task_instances where id = '${todayDaily}'`,
  (r) => r.rows[0].status === 'pending' && r.rows[0].completed_at !== null)
await expectError('Completing twice is rejected', 'authenticated', uKid2, `select public.complete_task('${todayDaily}')`)
await expectError('Kid cannot complete another day', 'authenticated', uKid2, `select public.complete_task('${otherDay}')`)
await expectOk('Weekly task can be completed any day of the week', 'authenticated', uKid2, `select public.complete_task('${weeklyInst}')`)
await expectError('Kid cannot complete a sibling\'s task', 'authenticated', uKid2, `select public.complete_task('${kid3Today}')`)
await expectError('Parent cannot use complete_task', 'authenticated', uA, `select public.complete_task('${onceInst}')`)
await expectOk('Kid undoes', 'authenticated', uKid2, `select public.undo_complete('${todayDaily}')`)
await expectOk('Status back to todo', 'authenticated', uKid2,
  `select status from public.task_instances where id = '${todayDaily}'`, (r) => r.rows[0].status === 'todo')
await expectError('Undo of a todo task is rejected', 'authenticated', uKid2, `select public.undo_complete('${todayDaily}')`)
await expectError('Kid cannot change instances directly', 'authenticated', uKid2,
  `update public.task_instances set status = 'approved' where id = '${todayDaily}'`)
await expectError('Parent cannot change instances directly', 'authenticated', uA,
  `update public.task_instances set points_awarded = 999 where id = '${todayDaily}'`)

// Parent: reject / approve
await expectOk('Kid completes again', 'authenticated', uKid2, `select public.complete_task('${todayDaily}')`)
await expectOk('Parent rejects ("Ej utfört")', 'authenticated', uA, `select public.reject_task('${todayDaily}')`)
await expectOk('Rejected: todo with rejected_count 1', 'authenticated', uA,
  `select status, rejected_count from public.task_instances where id = '${todayDaily}'`,
  (r) => r.rows[0].status === 'todo' && r.rows[0].rejected_count === 1)
await expectError('Reject needs a pending task', 'authenticated', uA, `select public.reject_task('${todayDaily}')`)
await expectOk('Kid completes once more', 'authenticated', uKid2, `select public.complete_task('${todayDaily}')`)
await expectOk('Parent approves', 'authenticated', uA, `select public.approve_task('${todayDaily}')`)
await expectOk('Approved with the task\'s points', 'authenticated', uA,
  `select status, points_awarded, reviewed_by from public.task_instances where id = '${todayDaily}'`,
  (r) => r.rows[0].status === 'approved' && r.rows[0].points_awarded === 10 && r.rows[0].reviewed_by === aMemberId)
await expectError('Approving twice is rejected', 'authenticated', uA, `select public.approve_task('${todayDaily}')`)
await expectOk('Parent marks a todo task done on the child\'s behalf', 'authenticated', uA, `select public.approve_task('${onceInst}')`)
await expectOk('Parent approves the weekly task', 'authenticated', uA, `select public.approve_task('${weeklyInst}')`)
await expectError('Kid cannot approve', 'authenticated', uKid2, `select public.approve_task('${kid3Today}')`)
await expectError('Kid cannot reject', 'authenticated', uKid2, `select public.reject_task('${kid3Today}')`)
await expectError('Other household cannot approve A tasks', 'authenticated', uB, `select public.approve_task('${kid3Today}')`)
await expectError('Undo after approval is rejected', 'authenticated', uKid2, `select public.undo_complete('${todayDaily}')`)

// weekly_points view
await expectOk('Kid sees own weekly points (30)', 'authenticated', uKid2,
  `select member_id, points from public.weekly_points`,
  (r) => r.rows.length === 1 && r.rows[0].member_id === kid2 && r.rows[0].points === 30)
await expectOk('Sibling does not see the points', 'authenticated', uKid3, `select * from public.weekly_points`, rows(0))
await expectOk('Parent sees household points', 'authenticated', uA, `select * from public.weekly_points`, rows(1))
await expectOk('Other household sees no points', 'authenticated', uB, `select * from public.weekly_points`, rows(0))
await expectError('anon cannot read weekly_points', 'anon', null, `select * from public.weekly_points`)

// Archiving removes not-yet-done instances from today on, keeps history.
await expectOk('Parent archives the sibling\'s task', 'authenticated', uA,
  `update public.tasks set active = false where id = '${kid3Task}'`, affected(1))
await expectOk('ensure removes its open instances from today', 'authenticated', uA,
  `select public.ensure_task_instances('${monday}') as n`)
await expectOk('Only instances before today remain', 'service_role', null,
  `select count(*)::int as n, bool_and(due_date < '${today}') as past from public.task_instances where task_id = '${kid3Task}'`,
  (r) => r.rows[0].n === 0 || r.rows[0].past === true)
await expectOk('Approved instances are never removed', 'service_role', null,
  `select count(*)::int as n from public.task_instances where status = 'approved'`, (r) => r.rows[0].n === 3)

// Allowance settings (supabase-js upsert form)
const upsertAllowance = (memberId, amount, goal, active, by) =>
  `insert into public.allowance_settings (member_id, weekly_amount, points_goal, active, updated_by)
   values ('${memberId}', ${amount}, ${goal}, ${active}, '${by}')
   on conflict (member_id) do update set member_id = excluded.member_id, weekly_amount = excluded.weekly_amount,
     points_goal = excluded.points_goal, active = excluded.active, updated_by = excluded.updated_by`
await expectOk('Parent sets allowance (upsert, new)', 'authenticated', uA, upsertAllowance(kid2, 50, 20, true, aMemberId), affected(1))
await expectOk('Parent changes allowance (upsert, existing)', 'authenticated', uA, upsertAllowance(kid2, 50, 25, true, aMemberId), affected(1))
await expectOk('Parent sets inactive allowance for sibling', 'authenticated', uA, upsertAllowance(kid3, 30, 40, false, aMemberId), affected(1))
await expectError('Kid cannot change own allowance', 'authenticated', uKid2, upsertAllowance(kid2, 999, 1, true, kid2))
await expectError('Other household cannot set A allowance', 'authenticated', uB, upsertAllowance(kid2, 1, 1, true, bMemberId))
await expectError('No allowance for a parent member', 'authenticated', uA, upsertAllowance(aMemberId, 1, 1, true, aMemberId))
await expectOk('Kid reads own allowance', 'authenticated', uKid2, `select * from public.allowance_settings`,
  (r) => r.rows.length === 1 && r.rows[0].member_id === kid2)
await expectOk('Sibling reads only own allowance', 'authenticated', uKid3, `select member_id from public.allowance_settings`,
  (r) => r.rows.length === 1 && r.rows[0].member_id === kid3)
await expectOk('Other household reads none', 'authenticated', uB, `select * from public.allowance_settings`, rows(0))

// Close the week and mark as paid
await db.exec(`insert into public.task_instances (household_id, task_id, member_id, due_date, status, points_awarded)
  values ('${hA}', '${dailyTask}', '${kid2}', '${lastMonday}', 'approved', 30)`)
await expectError('Cannot close the current week', 'authenticated', uA,
  `select * from public.close_allowance_week('${kid2}', '${monday}')`)
await expectOk('Parent closes last week', 'authenticated', uA,
  `select * from public.close_allowance_week('${kid2}', '${lastMonday}')`,
  (r) => r.rows[0].points === 30 && r.rows[0].goal === 25 && r.rows[0].reached === true && Number(r.rows[0].amount) === 50)
await expectError('Closing twice is rejected', 'authenticated', uA,
  `select * from public.close_allowance_week('${kid2}', '${lastMonday}')`)
await expectError('Cannot close when allowance is off', 'authenticated', uA,
  `select * from public.close_allowance_week('${kid3}', '${lastMonday}')`)
await expectError('Kid cannot close a week', 'authenticated', uKid2,
  `select * from public.close_allowance_week('${kid2}', '${lastMonday}')`)
await expectError('Other household cannot close A weeks', 'authenticated', uB,
  `select * from public.close_allowance_week('${kid2}', '${lastMonday}')`)
await expectError('Kid cannot write allowance_weeks', 'authenticated', uKid2,
  `update public.allowance_weeks set paid_at = now()`)
await expectOk('Other household cannot mark as paid', 'authenticated', uB,
  `select public.mark_allowance_paid('${kid2}', '${lastMonday}') as ok`, (r) => r.rows[0].ok === false)
await expectOk('Parent marks as paid', 'authenticated', uA,
  `select public.mark_allowance_paid('${kid2}', '${lastMonday}') as ok`, (r) => r.rows[0].ok === true)
await expectOk('Marking twice returns false', 'authenticated', uA,
  `select public.mark_allowance_paid('${kid2}', '${lastMonday}') as ok`, (r) => r.rows[0].ok === false)
await expectOk('Kid sees own closed, paid week', 'authenticated', uKid2,
  `select paid_at, paid_by from public.allowance_weeks`,
  (r) => r.rows.length === 1 && r.rows[0].paid_at !== null && r.rows[0].paid_by === aMemberId)
await expectOk('Sibling sees no closed weeks', 'authenticated', uKid3, `select * from public.allowance_weeks`, rows(0))

for (const table of ['tasks', 'task_instances', 'allowance_settings', 'allowance_weeks']) {
  await expectError(`anon cannot read ${table}`, 'anon', null, `select * from public.${table}`)
}
for (const fn of [`ensure_task_instances('${monday}')`, `complete_task('${todayDaily}')`, `approve_task('${todayDaily}')`]) {
  await expectError(`anon cannot call ${fn.split('(')[0]}`, 'anon', null, `select public.${fn}`)
}
// Kids still see no food data.
await expectOk('Kid 2 sees no recipes', 'authenticated', uKid2, `select * from public.recipes`, rows(0))

// ===========================================================================
// Phase 6: push subscriptions and the notify trigger
// ===========================================================================
console.log('\n--- Phase 6: push notifications ---')
const upsertSub = (memberId, endpoint) =>
  `insert into public.push_subscriptions (member_id, endpoint, p256dh, auth, user_agent)
   values ('${memberId}', '${endpoint}', 'p256dh-key', 'auth-key', 'test')
   on conflict (endpoint) do update set member_id = excluded.member_id, endpoint = excluded.endpoint,
     p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`
await expectOk('Parent saves own subscription (upsert, new)', 'authenticated', uA, upsertSub(aMemberId, 'https://push.example/a1'), affected(1))
await expectOk('Parent refreshes own subscription (upsert, same endpoint)', 'authenticated', uA, upsertSub(aMemberId, 'https://push.example/a1'), affected(1))
await expectOk('Kid saves own subscription', 'authenticated', uKid2, upsertSub(kid2, 'https://push.example/k2'), affected(1))
await expectError('Cannot save a subscription for someone else', 'authenticated', uA, upsertSub(kid2, 'https://push.example/x'))
await expectError('Cannot take over another member\'s endpoint', 'authenticated', uB, upsertSub(bMemberId, 'https://push.example/a1'))
await expectOk('Parent sees only own subscriptions', 'authenticated', uA, `select * from public.push_subscriptions`,
  (r) => r.rows.length === 1 && r.rows[0].member_id === aMemberId)
await expectOk('Kid sees only own subscriptions', 'authenticated', uKid2, `select * from public.push_subscriptions`, rows(1))
await expectOk('Other household sees none', 'authenticated', uB, `select * from public.push_subscriptions`, rows(0))
await expectOk('Other household cannot delete A subscriptions (0 rows)', 'authenticated', uB,
  `delete from public.push_subscriptions`, affected(0))
await expectError('anon cannot read subscriptions', 'anon', null, `select * from public.push_subscriptions`)
await expectOk('Kid deletes own subscription', 'authenticated', uKid2,
  `delete from public.push_subscriptions where member_id = '${kid2}'`, affected(1))

// The trigger calls notify-parents (via pg_net) only when a task becomes pending.
const requestCount = async () => (await db.query(`select count(*)::int as n from net._test_requests`)).rows[0].n
const homeworkTask = (await expectOk('Parent creates another task', 'authenticated', uA, insertTask(kid2, 'Läxor', 'daily'))).rows[0].id
await expectOk('ensure creates today\'s instance', 'authenticated', uKid2, `select public.ensure_task_instances('${today}')`)
const homework = await inst(homeworkTask, today)
const before = await requestCount()
await expectOk('Kid completes → task pending', 'authenticated', uKid2, `select public.complete_task('${homework}')`)
{
  // Read the stand-in table as superuser (it is test-only).
  const last = (await db.query(`select url, body from net._test_requests order by id desc limit 1`)).rows[0]
  report('Trigger requested notify-parents for this instance',
    last.url.endsWith('/functions/v1/notify-parents') && last.body.instance_id === homework, '')
}
const afterComplete = await requestCount()
report('Exactly one request for the completion', afterComplete === before + 1, `(${before} → ${afterComplete})`)
await expectOk('Parent rejects', 'authenticated', uA, `select public.reject_task('${homework}')`)
await expectOk('Parent approves on the child\'s behalf', 'authenticated', uA, `select public.approve_task('${homework}')`)
const afterReview = await requestCount()
report('No requests for reject or approve', afterReview === afterComplete, `(${afterComplete} → ${afterReview})`)
await expectOk('notified_at starts empty (set by the Edge Function)', 'service_role', null,
  `select notified_at from public.task_instances where id = '${homework}'`, (r) => r.rows[0].notified_at === null)
await expectError('Clients cannot call the trigger function', 'authenticated', uA, `select public.notify_parents_on_pending()`)

// ===========================================================================
// Phase 7: Drive import log (written by the drive-import Edge Function)
// ===========================================================================
console.log('\n--- Phase 7: drive import log ---')
await expectOk('service_role logs an imported file', 'service_role', null,
  `insert into public.drive_import_log (household_id, file_id, file_name, status) values ('${hA}', 'drive-file-1', 'recept.json', 'imported')`, affected(1))
await expectError('The same file cannot be logged twice', 'service_role', null,
  `insert into public.drive_import_log (household_id, file_id, file_name, status) values ('${hA}', 'drive-file-1', 'recept.json', 'imported')`)
await expectOk('Parent reads own household log', 'authenticated', uA, `select * from public.drive_import_log`, rows(1))
await expectOk('Other household reads nothing', 'authenticated', uB, `select * from public.drive_import_log`, rows(0))
await expectOk('Kid reads nothing', 'authenticated', uKid2, `select * from public.drive_import_log`, rows(0))
await expectError('Parent cannot write the log', 'authenticated', uA,
  `insert into public.drive_import_log (household_id, file_id, file_name, status) values ('${hA}', 'x', 'x.json', 'imported')`)
await expectError('anon cannot read the log', 'anon', null, `select * from public.drive_import_log`)

// ===========================================================================
// Phase 8: keepalive ping
// ===========================================================================
console.log('\n--- Phase 8: keepalive ---')
await expectOk('anon can call ping()', 'anon', null, `select public.ping() as ok`, (r) => r.rows[0].ok === true)

// ===========================================================================
// Kids' design: pixel-art avatars
// ===========================================================================
console.log('\n--- Avatars ---')
await expectOk('Kid sets own avatar and colour', 'authenticated', uKid2,
  `select public.set_my_avatar('dragon', '#2BB39A')`)
await expectOk('Kid avatar saved and visible to the parent', 'authenticated', uA,
  `select avatar, color from public.members where id = '${kid2}'`,
  (r) => r.rows[0].avatar === 'dragon' && r.rows[0].color === '#2BB39A')
await expectError('Unknown avatar rejected', 'authenticated', uKid2, `select public.set_my_avatar('t-rex', '#2BB39A')`)
await expectError('Invalid colour rejected', 'authenticated', uKid2, `select public.set_my_avatar('fox', 'red')`)
await expectOk('Kid cannot change a sibling (only own row changes)', 'authenticated', uKid2,
  `select public.set_my_avatar('bee', '#FFC53D')`)
await expectOk('Sibling unchanged', 'service_role', null,
  `select avatar from public.members where id = '${kid3}'`, (r) => r.rows[0].avatar === null)
await expectOk('Kid still cannot update members directly (0 rows)', 'authenticated', uKid2,
  `update public.members set avatar = 'owl' where id = '${kid2}'`, affected(0))
await expectOk('Parent sets a child avatar directly', 'authenticated', uA,
  `update public.members set avatar = 'owl' where id = '${kid3}'`, affected(1))
await expectError('anon cannot call set_my_avatar', 'anon', null, `select public.set_my_avatar('fox', '#FF8A3D')`)
await expectError('User without household cannot call set_my_avatar', 'authenticated', '00000000-0000-0000-0000-0000000000ff',
  `select public.set_my_avatar('fox', '#FF8A3D')`)

console.log('\n--- Delete tasks ---')
const delTask = (await expectOk('Parent creates a task to delete', 'authenticated', uA, insertTask(kid2, 'Testuppgift', 'daily'))).rows[0].id
await expectOk('Instances are created for it', 'authenticated', uA, `select public.ensure_task_instances('${monday}')`)
const delToday = await inst(delTask, today)
await expectOk('Parent approves it (10 points)', 'authenticated', uA, `select public.approve_task('${delToday}')`)
const kid2Points = async () => (await db.query(
  `select coalesce(sum(points), 0)::int as p from public.weekly_points where member_id = '${kid2}'`)).rows[0].p
const pointsBefore = await kid2Points()
await expectError('Kid cannot delete a task', 'authenticated', uKid2, `select public.delete_task('${delTask}')`)
await expectError('Other household cannot delete it', 'authenticated', uB, `select public.delete_task('${delTask}')`)
await expectError('anon cannot delete it', 'anon', null, `select public.delete_task('${delTask}')`)
await expectError('Unknown task is rejected', 'authenticated', uA, `select public.delete_task('00000000-0000-0000-0000-0000000000aa')`)
await expectOk('Task still exists after the rejected attempts', 'service_role', null,
  `select id from public.tasks where id = '${delTask}'`, rows(1))
await expectOk('Parent deletes the done task', 'authenticated', uA, `select public.delete_task('${delTask}')`)
await expectOk('Task is gone', 'service_role', null, `select id from public.tasks where id = '${delTask}'`, rows(0))
await expectOk('Its instances are gone', 'service_role', null,
  `select id from public.task_instances where task_id = '${delTask}'`, rows(0))
report('Its points are gone from weekly_points', (await kid2Points()) === pointsBefore - 10, `before ${pointsBefore}, after ${await kid2Points()}`)

console.log('\n--- Kid theme ---')
const themeOf = async (id) => (await db.query(`select kid_theme from public.households where id = '${id}'`)).rows[0].kid_theme
await expectOk('Parent switches the Christmas theme on', 'authenticated', uA,
  `update public.households set kid_theme = 'christmas' where id = '${hA}'`, affected(1))
await expectOk('Kid can read the theme', 'authenticated', uKid2,
  `select kid_theme from public.households`, (r) => r.rows.length === 1 && r.rows[0].kid_theme === 'christmas')
await expectOk('Kid cannot change the theme (0 rows)', 'authenticated', uKid2,
  `update public.households set kid_theme = null where id = '${hA}'`, affected(0))
await expectOk('Other household cannot change the theme (0 rows)', 'authenticated', uB,
  `update public.households set kid_theme = null where id = '${hA}'`, affected(0))
await expectError('Unknown theme is rejected', 'authenticated', uA,
  `update public.households set kid_theme = 'halloween' where id = '${hA}'`)
await expectError('anon cannot change the theme', 'anon', null, `update public.households set kid_theme = null`)
report('Theme is still on, and only for that household', (await themeOf(hA)) === 'christmas' && (await themeOf(hB)) === null, '')
await expectOk('Parent switches the theme off', 'authenticated', uA,
  `update public.households set kid_theme = null where id = '${hA}'`, affected(1))

console.log('\n--- Super tasks and tasks for one week ---')
const superTask = (await expectOk('Parent creates a super task', 'authenticated', uA,
  insertTask(kid2, 'Lägga sig i tid', 'daily', 'is_super=true'))).rows[0].id
await expectError('Kid cannot create a super task', 'authenticated', uKid2, insertTask(kid2, 'Fusk', 'daily', 'is_super=true'))
await expectError('A super task must have weekdays', 'authenticated', uA, insertTask(kid2, 'X', 'weekly', 'is_super=true'))
await expectError('is_super cannot be changed later', 'authenticated', uA,
  `update public.tasks set is_super = false where id = '${superTask}'`)
await expectError('Kid cannot settle a super task itself', 'authenticated', uKid2,
  `select public.settle_super_task('${superTask}', '${monday}')`)
await db.exec(`update public.tasks set created_at = now() - interval '30 days' where id = '${superTask}'`)
const superParts = async (weekStart = monday) => (await db.query(`select id, due_date, status, points_awarded
  from public.task_instances where task_id = '${superTask}'
  and due_date between '${weekStart}'::date and '${weekStart}'::date + 6 order by due_date`)).rows
const superPoints = (parts) => parts.reduce((sum, p) => sum + (p.points_awarded ?? 0), 0)
const ensureWeek = (weekStart = monday) => as('authenticated', uA, `select public.ensure_task_instances('${weekStart}')`)

await ensureWeek()
let parts = await superParts()
report('A super task has one part per day', parts.length === 7, `${parts.length}`)
const superToday = parts.find((p) => dkey(p.due_date) === today).id
await expectOk('Kid completes today\'s part', 'authenticated', uKid2, `select public.complete_task('${superToday}')`)
await expectOk('Parent answers "Ej utfört"', 'authenticated', uA, `select public.reject_task('${superToday}')`)
await expectOk('The part has failed', 'authenticated', uKid2,
  `select status from public.task_instances where id = '${superToday}'`, (r) => r.rows[0].status === 'failed')
await expectError('Kid cannot try a failed part again', 'authenticated', uKid2, `select public.complete_task('${superToday}')`)
await expectError('Kid cannot approve a failed part', 'authenticated', uKid2, `select public.approve_task('${superToday}')`)
await ensureWeek()
report('A failed part is kept', (await superParts()).find((p) => p.id === superToday)?.status === 'failed', '')
const beforeSuper = await kid2Points()
for (const p of parts.filter((p) => p.id !== superToday)) {
  await as('authenticated', uA, `select public.approve_task('${p.id}')`)
}
report('No points while one part has failed', (await kid2Points()) === beforeSuper, '')
await expectOk('Parent corrects the failed part', 'authenticated', uA, `select public.approve_task('${superToday}')`)
report('All parts approved gives the points once', (await kid2Points()) === beforeSuper + 10, `${beforeSuper} → ${await kid2Points()}`)
await ensureWeek()
report('Showing the week again changes nothing', (await kid2Points()) === beforeSuper + 10, '')
await expectError('Kid cannot change the points', 'authenticated', uKid2,
  `update public.task_instances set points_awarded = 99 where task_id = '${superTask}'`)

// A new part later in an unfinished week withdraws the points until it is approved.
await db.exec(`delete from public.task_instances where id = '${parts[6].id}'`)
await db.exec(`update public.tasks set weekdays = '{1,2,3,4,5,6}' where id = '${superTask}'`)
if (today !== sunday) {
  await ensureWeek()
  report('Without Sunday the week is complete', superPoints(await superParts()) === 10, '')
}
await db.exec(`update public.tasks set weekdays = '{1,2,3,4,5,6,7}' where id = '${superTask}'`)
await ensureWeek()
report('Adding Sunday takes the points back', superPoints(await superParts()) === 0, '')

// Archived halfway: the parts that were approved do not become a full week.
await db.exec(`update public.tasks set active = false where id = '${superTask}'`)
await ensureWeek()
report('Archiving halfway gives no points', superPoints(await superParts()) === 0, '')
await db.exec(`update public.tasks set active = true, weekdays = '{1,2,3}' where id = '${superTask}'`)

// Last week: the last part is approved after the week has ended.
await ensureWeek(lastMonday)
parts = await superParts(lastMonday)
report('Last week follows the chosen weekdays', parts.length === 3, `${parts.length}`)
await expectError('Kid cannot complete a missed part', 'authenticated', uKid2, `select public.complete_task('${parts[0].id}')`)
for (const p of parts) await as('authenticated', uA, `select public.approve_task('${p.id}')`)
report('An ended week can still be approved', superPoints(await superParts(lastMonday)) === 10, '')
await db.exec(`update public.tasks set weekdays = '{1,2,3,4,5}' where id = '${superTask}'`)
await ensureWeek(lastMonday)
parts = await superParts(lastMonday)
report('New weekdays do not change an ended week', parts.length === 3 && superPoints(parts) === 10, `${parts.length}`)

const nextMonday = (await db.query(`select ('${monday}'::date + 7)::text as d`)).rows[0].d
const thirdMonday = (await db.query(`select ('${monday}'::date + 14)::text as d`)).rows[0].d
for (const [recurrence, count] of [['daily', 7], ['weekly', 1]]) {
  const id = (await expectOk(`Parent creates a ${recurrence} task for next week only`, 'authenticated', uA,
    insertTask(kid2, 'En vecka', recurrence, `only_week='${nextMonday}'`))).rows[0].id
  for (const week of [monday, nextMonday, thirdMonday]) await ensureWeek(week)
  const due = (await db.query(`select due_date from public.task_instances where task_id = '${id}'`)).rows.map((r) => dkey(r.due_date))
  report(`It exists in that week only (${count})`, due.length === count && due.every((d) => d >= nextMonday && d < thirdMonday), due.join())
  await expectOk('Parent makes it repeat every week', 'authenticated', uA,
    `update public.tasks set only_week = null where id = '${id}'`, affected(1))
  await as('authenticated', uA, `select public.delete_task('${id}')`)
}
await expectError('only_week must be a Monday', 'authenticated', uA,
  insertTask(kid2, 'X', 'daily', `only_week='${sunday}'`))

const partTask = (await expectOk('Parent creates an evening task', 'authenticated', uA,
  insertTask(kid2, 'Borsta tänderna', 'daily', `day_part='evening'`))).rows[0].id
await expectOk('Parent moves it to the morning', 'authenticated', uA,
  `update public.tasks set day_part = 'morning' where id = '${partTask}'`, affected(1))
await expectOk('Kid cannot move it', 'authenticated', uKid2,
  `update public.tasks set day_part = 'evening' where id = '${partTask}'`, affected(0))
await expectError('Unknown day_part rejected', 'authenticated', uA, insertTask(kid2, 'X', 'daily', `day_part='night'`))
await expectOk('A task without a chosen time is "during the day"', 'authenticated', uA,
  `select 1 from public.tasks where id = '${dailyTask}' and day_part = 'day'`, rows(1))
await as('authenticated', uA, `select public.delete_task('${partTask}')`)

console.log('\n--- Parent invites ---')
const uInvited = '00000000-0000-0000-0000-0000000000e1'
await db.exec(`
  insert into auth.users (id, email) values ('${uInvited}', 'inbjuden@example.com');
  insert into public.members (household_id, user_id, display_name, role)
    values ('${hA}', '${uInvited}', 'Förälder 3', 'parent'), ('${hA}', null, 'Förälder 4', 'parent');
`)
const listInvites = `select * from public.list_parent_invites() order by email`
await expectOk('A sees who has not joined yet, with the address if there is an account', 'authenticated', uA,
  listInvites, (r) => r.rows.map((x) => x.email).join() === 'inbjuden@example.com,')
await expectOk('Other household sees no invites of A', 'authenticated', uB, listInvites, rows(0))
await expectOk('Kid sees no invites', 'authenticated', uKid, listInvites, rows(0))
await expectError('anon cannot call list_parent_invites', 'anon', null, listInvites)
await db.exec(`update auth.users set email_confirmed_at = now() where id = '${uInvited}'`)
await expectOk('Someone who has joined is no longer listed', 'authenticated', uA, listInvites, rows(1))

console.log(`\n${failures === 0 ? 'ALL TESTS PASSED' : failures + ' TEST(S) FAILED'}`)
process.exit(failures === 0 ? 0 : 1)
