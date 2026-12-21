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
  create table auth.users (id uuid primary key, email text);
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
`)
for (const file of migrationFiles) {
  await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
  console.log(`Applied ${file}`)
}
console.log('')

const uA = '00000000-0000-0000-0000-00000000000a'
const uB = '00000000-0000-0000-0000-00000000000b'
const uC = '00000000-0000-0000-0000-00000000000c'
const uKid = '00000000-0000-0000-0000-0000000000dd'
await db.exec(`insert into auth.users (id) values ('${uA}'), ('${uB}'), ('${uC}'), ('${uKid}')`)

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

console.log(`\n${failures === 0 ? 'ALL TESTS PASSED' : failures + ' TEST(S) FAILED'}`)
process.exit(failures === 0 ? 0 : 1)
