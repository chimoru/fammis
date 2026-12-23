import { createClient } from '@supabase/supabase-js'
import { captureAuthRedirect } from '../auth/authRedirect.ts'

// Public values only (safe to expose). They are injected at build time from
// GitHub Actions variables, or from .env.local during local development.
const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. See .env.example.',
  )
}

// Must run before createClient(), which consumes the tokens in the URL hash.
captureAuthRedirect()

export const supabase = createClient(url, publishableKey)

/**
 * Signs out on this device only. supabase-js signs the user out on *all* devices
 * by default, which would throw a child or parent out on their other devices.
 */
export function signOut() {
  return supabase.auth.signOut({ scope: 'local' })
}

/** The app's own URL, used as redirect target in auth emails. */
export function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).toString()
}
