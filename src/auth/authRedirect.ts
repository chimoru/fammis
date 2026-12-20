// Auth emails (invite, password reset) link back to the app with information in
// the URL hash, e.g. "#access_token=...&type=invite" or "#error=...&error_code=otp_expired".
// That clashes with HashRouter, so we read it before Supabase and the router do.

const MUST_SET_PASSWORD_KEY = 'fammis.mustSetPassword'
let redirectErrorCode: string | null = null

export function captureAuthRedirect(): void {
  const hash = window.location.hash.replace(/^#/, '')
  // Normal app routes look like "#/recept"; auth redirects do not start with "/".
  if (!hash || hash.startsWith('/')) return

  const params = new URLSearchParams(hash)
  const type = params.get('type')
  if (type === 'invite' || type === 'recovery') {
    sessionStorage.setItem(MUST_SET_PASSWORD_KEY, '1')
  }

  if (params.has('error') || params.has('error_code')) {
    redirectErrorCode = params.get('error_code') ?? params.get('error')
    // No tokens to process: go straight to the start page.
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
  }
}

export function mustSetPassword(): boolean {
  return sessionStorage.getItem(MUST_SET_PASSWORD_KEY) === '1'
}

export function setMustSetPassword(value: boolean): void {
  if (value) sessionStorage.setItem(MUST_SET_PASSWORD_KEY, '1')
  else sessionStorage.removeItem(MUST_SET_PASSWORD_KEY)
}

/** Error from an expired/used email link, shown once on the login page. */
export function takeRedirectError(): string | null {
  const code = redirectErrorCode
  redirectErrorCode = null
  return code
}
