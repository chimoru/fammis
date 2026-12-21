// Shared helpers for kid login (used by several Edge Functions).
// Only Web Crypto and the admin Supabase client are used here.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
export type AdminClient = SupabaseClient<any, any, any>;

export const MAX_PIN_ATTEMPTS = 5;
export const LOCK_MINUTES = 5;
const PBKDF2_ITERATIONS = 100_000;

export function errorResponse(status: number, error: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error, ...extra }, { status });
}

// ---------------------------------------------------------------------------
// Tokens and hashes
// ---------------------------------------------------------------------------

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(byteLength = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

/** Device tokens are long and random, so a plain SHA-256 is enough. */
export async function hashDeviceToken(token: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
}

async function pbkdf2(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
  return toHex(bits);
}

/** Stored as "pbkdf2$<iterations>$<salt hex>$<hash hex>". */
export async function hashPin(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(pin, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt.buffer)}$${hash}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [scheme, iterations, saltHex, expected] = stored.split("$");
  if (scheme !== "pbkdf2" || !iterations || !saltHex || !expected) return false;
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const actual = await pbkdf2(pin, salt, Number(iterations));
  // Constant-time comparison.
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export const PIN_PATTERN = /^\d{4}$/;

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** Made-up address for a child's account (PLAN.md): never receives email. */
export function kidEmail(memberId: string): string {
  return `${memberId}@barn.fammis.invalid`;
}

export interface KidMember {
  id: string;
  household_id: string;
  user_id: string | null;
  role: string;
  display_name: string;
}

/**
 * Makes sure the child has an auth account and returns its user id.
 * The password is random and never shown; children sign in through kid-login.
 */
export async function ensureKidAccount(admin: AdminClient, member: KidMember): Promise<string> {
  if (member.user_id) return member.user_id;

  const { data, error } = await admin.auth.admin.createUser({
    email: kidEmail(member.id),
    password: randomToken(32),
    email_confirm: true,
    app_metadata: { fammis_kid: true },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);

  const { error: linkError } = await admin
    .from("members")
    .update({ user_id: data.user.id })
    .eq("id", member.id)
    .is("user_id", null);
  if (linkError) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw new Error(`Linking account failed: ${linkError.message}`);
  }
  return data.user.id;
}

/** The caller's member row (parent check is done by the caller). */
export async function loadCaller(admin: AdminClient, userId: string) {
  const { data, error } = await admin
    .from("members")
    .select("id, household_id, role")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data as { id: string; household_id: string; role: string } | null;
}

export async function loadChild(admin: AdminClient, memberId: string, householdId: string) {
  const { data, error } = await admin
    .from("members")
    .select("id, household_id, user_id, role, display_name")
    .eq("id", memberId)
    .eq("household_id", householdId)
    .eq("role", "child")
    .maybeSingle();
  if (error) throw error;
  return data as KidMember | null;
}

/** An active (not revoked) kids' device for a device token, or null. */
export async function loadDevice(admin: AdminClient, deviceToken: string) {
  const { data, error } = await admin
    .from("kid_devices")
    .select("id, household_id, name, member_id")
    .eq("token_hash", await hashDeviceToken(deviceToken))
    .is("revoked_at", null)
    .maybeSingle();
  if (error) throw error;
  return data as { id: string; household_id: string; name: string; member_id: string | null } | null;
}
