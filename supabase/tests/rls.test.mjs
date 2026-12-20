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

console.log(`\n${failures === 0 ? 'ALL TESTS PASSED' : failures + ' TEST(S) FAILED'}`)
process.exit(failures === 0 ? 0 : 1)
