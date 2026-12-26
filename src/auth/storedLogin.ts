/**
 * True when the login saved on this device belongs to an adult. Read directly from
 * supabase-js' storage, as it is needed before the session is ready (an expired session
 * is first renewed over the network). Only decides which loading screen to show.
 */
export function hasStoredAdultLogin(): boolean {
  try {
    const project = new URL(import.meta.env.VITE_SUPABASE_URL ?? '').hostname.split('.')[0]
    const stored = JSON.parse(localStorage.getItem(`sb-${project}-auth-token`) ?? 'null')
    return isAdultEmail(stored?.user?.email)
  } catch {
    return false
  }
}

/** Children's accounts have made-up addresses (supabase/functions/_shared/kid.ts). */
export function isAdultEmail(email: string | undefined): boolean {
  return !!email && !email.endsWith('@barn.fammis.invalid')
}
