import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/authContext.ts'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import { Button, ErrorText, FullScreenLoader } from '../../components/ui.tsx'
import { fetchKidProfiles, kidSignIn, type KidProfile } from '../../data/kids.ts'
import { errorMessage } from '../../lib/errors.ts'
import { FunctionError } from '../../lib/functions.ts'

// Shown on a kids' device when nobody is signed in.
//   single-child device: signs the child in automatically
//   shared device: profile picker → PIN pad
export default function KidDeviceScreen() {
  const { kidDevice } = useAuth()
  return kidDevice!.mode === 'single' ? <SingleChildSignIn /> : <ProfilePicker />
}

/** Clears the device if the server says it has been revoked. */
function useHandleRevoked(error: unknown) {
  const { setKidDevice } = useAuth()
  useEffect(() => {
    if (error instanceof FunctionError && error.code === 'device_revoked') setKidDevice(null)
  }, [error, setKidDevice])
}

function SingleChildSignIn() {
  const { kidDevice } = useAuth()
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const started = useRef(-1)
  useHandleRevoked(error)

  useEffect(() => {
    // Run once per attempt (React StrictMode runs effects twice in development).
    if (started.current === attempt) return
    started.current = attempt
    kidSignIn(kidDevice!.token).catch(setError)
  }, [attempt, kidDevice])

  if (!error) return <FullScreenLoader />
  return (
    <KidScreen>
      <ErrorText>{errorMessage(error)}</ErrorText>
      <Button
        onClick={() => {
          setError(null)
          setAttempt((a) => a + 1)
        }}
      >
        Försök igen
      </Button>
    </KidScreen>
  )
}

function ProfilePicker() {
  const { kidDevice } = useAuth()
  const [selected, setSelected] = useState<KidProfile | null>(null)
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['kid-profiles', kidDevice!.token],
    queryFn: () => fetchKidProfiles(kidDevice!.token),
    retry: false,
  })
  useHandleRevoked(error)

  if (isLoading) return <FullScreenLoader />

  if (selected) {
    return (
      <PinPad
        profile={selected}
        onBack={() => {
          setSelected(null)
          refetch()
        }}
      />
    )
  }

  return (
    <KidScreen>
      <h1 className="text-center text-3xl font-bold text-teal-700">Vem är du?</h1>
      <ErrorText>{error && errorMessage(error)}</ErrorText>
      {data && data.profiles.length === 0 && (
        <p className="text-center text-slate-600">
          Inga barn har PIN-kod ännu. En vuxen kan sätta PIN-koder under Inställningar → Familj.
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {data?.profiles.map((profile) => (
          <button
            key={profile.id}
            type="button"
            onClick={() => setSelected(profile)}
            className="flex flex-col items-center gap-2 rounded-3xl bg-white p-5 shadow-sm active:scale-95"
          >
            <span className="scale-150 p-3">
              <MemberAvatar member={profile} />
            </span>
            <span className="text-lg font-semibold text-slate-900">{profile.display_name}</span>
            {profile.locked_until && (
              <span className="text-xs text-amber-700">Låst till {format(new Date(profile.locked_until), 'HH:mm')}</span>
            )}
          </button>
        ))}
      </div>
      {error != null && <Button onClick={() => refetch()}>Försök igen</Button>}
    </KidScreen>
  )
}

function PinPad({ profile, onBack }: { profile: KidProfile; onBack: () => void }) {
  const { kidDevice } = useAuth()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(
    profile.locked_until ? lockedMessage(profile.locked_until) : null,
  )
  const [error, setError] = useState<unknown>(null)
  useHandleRevoked(error)

  async function submit(code: string) {
    setBusy(true)
    setMessage(null)
    try {
      await kidSignIn(kidDevice!.token, profile.id, code)
      // Success: the session changes and the app shows the child's page.
    } catch (e) {
      setPin('')
      setBusy(false)
      if (e instanceof FunctionError && e.code === 'wrong_pin') {
        const left = Number(e.data.attempts_left)
        setMessage(`Fel PIN-kod. ${left} försök kvar.`)
      } else if (e instanceof FunctionError && e.code === 'locked') {
        setMessage(lockedMessage(String(e.data.locked_until)))
      } else {
        setError(e)
        setMessage(errorMessage(e))
      }
    }
  }

  function press(digit: string) {
    if (busy || pin.length >= 4) return
    const next = pin + digit
    setPin(next)
    if (next.length === 4) submit(next)
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']

  return (
    <KidScreen>
      <button type="button" onClick={onBack} className="self-start text-lg text-teal-700">
        ‹ Byt profil
      </button>
      <div className="flex flex-col items-center gap-2">
        <span className="scale-150 p-3">
          <MemberAvatar member={profile} />
        </span>
        <h1 className="text-2xl font-bold text-slate-900">Hej {profile.display_name}!</h1>
        <p className="text-slate-600">Skriv din PIN-kod</p>
      </div>
      <div className="flex justify-center gap-4" aria-label={`${pin.length} av 4 siffror`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-5 w-5 rounded-full ${i < pin.length ? 'bg-teal-700' : 'bg-slate-300'}`} />
        ))}
      </div>
      <p role="alert" className="min-h-6 text-center font-medium text-red-700">
        {message}
      </p>
      <div className="mx-auto grid w-full max-w-xs grid-cols-3 gap-3">
        {keys.map((key, i) =>
          key === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              disabled={busy}
              onClick={() => (key === '⌫' ? setPin((p) => p.slice(0, -1)) : press(key))}
              aria-label={key === '⌫' ? 'Radera' : key}
              className="h-16 rounded-2xl bg-white text-2xl font-semibold text-slate-900 shadow-sm active:bg-teal-50 disabled:opacity-50"
            >
              {key}
            </button>
          ),
        )}
      </div>
    </KidScreen>
  )
}

function lockedMessage(lockedUntil: string): string {
  return `För många fel försök. Försök igen kl. ${format(new Date(lockedUntil), 'HH:mm')}.`
}

/** Full-screen layout for the kids' screens, with a discreet adult login link. */
function KidScreen({ children }: { children: ReactNode }) {
  const { setAdultLogin } = useAuth()
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 p-6">
      {children}
      <button type="button" onClick={() => setAdultLogin(true)} className="mt-6 text-sm text-slate-400 underline">
        Vuxen? Logga in här
      </button>
    </main>
  )
}
