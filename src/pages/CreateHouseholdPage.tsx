import { useState, type FormEvent } from 'react'
import { AuthScreen, Button, ErrorText, TextField } from '../components/ui.tsx'
import { useCreateHousehold } from '../data/members.ts'
import { errorMessage } from '../lib/errors.ts'
import { supabase } from '../lib/supabase.ts'

// First-time setup: the first parent creates the household.
export default function CreateHouseholdPage() {
  const [householdName, setHouseholdName] = useState('')
  const [displayName, setDisplayName] = useState('')
  const createHousehold = useCreateHousehold()

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    createHousehold.mutate({
      householdName: householdName.trim(),
      displayName: displayName.trim(),
    })
  }

  return (
    <AuthScreen title="Välkommen!">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">
          Skapa ert hushåll. Sedan kan du lägga till barnen och bjuda in en annan vuxen.
        </p>
        <TextField
          label="Hushållets namn"
          placeholder="Till exempel Familjen"
          required
          maxLength={60}
          value={householdName}
          onChange={(e) => setHouseholdName(e.target.value)}
        />
        <TextField
          label="Ditt namn"
          placeholder="Till exempel Förälder 1"
          required
          maxLength={40}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <ErrorText>{createHousehold.error && errorMessage(createHousehold.error)}</ErrorText>
        <Button type="submit" disabled={createHousehold.isPending}>
          {createHousehold.isPending ? 'Skapar …' : 'Skapa hushåll'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => supabase.auth.signOut()}>
          Logga ut
        </Button>
      </form>
    </AuthScreen>
  )
}
