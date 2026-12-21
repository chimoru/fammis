import { useEffect } from 'react'
import { useAuth } from '../auth/authContext.ts'
import { AuthScreen, Button } from '../components/ui.tsx'
import { fetchKidProfiles } from '../data/kids.ts'
import { FunctionError } from '../lib/functions.ts'
import { supabase } from '../lib/supabase.ts'

// The child's page. The real task view comes in phase 5.
export default function KidPlaceholderPage({ name }: { name: string }) {
  const { kidDevice, setKidDevice, setAdultLogin } = useAuth()

  // If a parent has revoked this device, sign the child out when the app opens.
  useEffect(() => {
    if (!kidDevice) return
    fetchKidProfiles(kidDevice.token).catch((error) => {
      if (error instanceof FunctionError && error.code === 'device_revoked') {
        setKidDevice(null)
        supabase.auth.signOut()
      }
    })
  }, [kidDevice, setKidDevice])

  return (
    <AuthScreen title={`Hej ${name}!`}>
      <p className="text-center text-slate-600">Din uppgiftssida kommer snart.</p>
      {kidDevice?.mode === 'shared' && (
        <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
          Byt profil
        </Button>
      )}
      {!kidDevice && (
        <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
          Logga ut
        </Button>
      )}
      {kidDevice && (
        <button
          type="button"
          onClick={async () => {
            await supabase.auth.signOut()
            setAdultLogin(true)
          }}
          className="mt-6 text-sm text-slate-400 underline"
        >
          Vuxen? Logga in här
        </button>
      )}
    </AuthScreen>
  )
}
