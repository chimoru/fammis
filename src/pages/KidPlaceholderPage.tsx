import { AuthScreen, Button } from '../components/ui.tsx'
import { supabase } from '../lib/supabase.ts'

// Children get their own view in a later phase.
export default function KidPlaceholderPage({ name }: { name: string }) {
  return (
    <AuthScreen title={`Hej ${name}!`}>
      <p className="text-center text-slate-600">Din uppgiftssida kommer snart.</p>
      <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
        Logga ut
      </Button>
    </AuthScreen>
  )
}
