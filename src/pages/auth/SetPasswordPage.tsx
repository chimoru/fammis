import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/authContext.ts'
import { AuthScreen, Button, ErrorText, TextField } from '../../components/ui.tsx'
import { errorMessage } from '../../lib/errors.ts'
import { supabase } from '../../lib/supabase.ts'

const MIN_LENGTH = 8

// Shown after following an invite or password-reset link.
export default function SetPasswordPage() {
  const { passwordSet } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (password.length < MIN_LENGTH) {
      setError(`Lösenordet måste ha minst ${MIN_LENGTH} tecken.`)
      return
    }
    if (password !== confirm) {
      setError('Lösenorden matchar inte.')
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(errorMessage(error))
    else passwordSet()
  }

  return (
    <AuthScreen title="Välj lösenord">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">
          Välj ett lösenord som du använder för att logga in i Fammis.
        </p>
        <TextField
          label="Nytt lösenord"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          label="Upprepa lösenordet"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>
          {busy ? 'Sparar …' : 'Spara lösenord'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => supabase.auth.signOut()}>
          Avbryt och logga ut
        </Button>
      </form>
    </AuthScreen>
  )
}
