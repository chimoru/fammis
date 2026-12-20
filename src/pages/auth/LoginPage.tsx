import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { takeRedirectError } from '../../auth/authRedirect.ts'
import { AuthScreen, Button, ErrorText, TextField } from '../../components/ui.tsx'
import { errorMessage } from '../../lib/errors.ts'
import { supabase } from '../../lib/supabase.ts'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  // An expired/used email link brings the user here with an error code.
  const [error, setError] = useState<string | null>(() => {
    const code = takeRedirectError()
    return code ? errorMessage({ code }) : null
  })

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(errorMessage(error))
    // On success the auth listener updates the session and the app re-renders.
  }

  return (
    <AuthScreen title="Logga in">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          label="E-postadress"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Lösenord"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>
          {busy ? 'Loggar in …' : 'Logga in'}
        </Button>
      </form>
      <Link to="/glomt-losenord" className="text-center text-sm text-teal-700 underline">
        Glömt lösenordet?
      </Link>
    </AuthScreen>
  )
}
