import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AuthScreen, Button, ErrorText, SuccessText, TextField } from '../../components/ui.tsx'
import { errorMessage } from '../../lib/errors.ts'
import { appUrl, supabase } from '../../lib/supabase.ts'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: appUrl(),
    })
    setBusy(false)
    if (error) setError(errorMessage(error))
    else setSent(true)
  }

  return (
    <AuthScreen title="Glömt lösenordet">
      {sent ? (
        <SuccessText>
          Om det finns ett konto för {email.trim()} har vi skickat ett mejl med en länk. Öppna länken
          för att välja ett nytt lösenord.
        </SuccessText>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            Skriv din e-postadress så skickar vi en länk där du kan välja ett nytt lösenord.
          </p>
          <TextField
            label="E-postadress"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy}>
            {busy ? 'Skickar …' : 'Skicka länk'}
          </Button>
        </form>
      )}
      <Link to="/" className="flex min-h-11 items-center justify-center font-semibold text-sage">
        Tillbaka till inloggningen
      </Link>
    </AuthScreen>
  )
}
