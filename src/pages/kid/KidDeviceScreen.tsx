import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/authContext.ts'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import StarIcon from '../../components/kid/StarIcon.tsx'
import { FullScreenLoader } from '../../components/ui.tsx'
import { fetchKidProfiles, kidSignIn, type KidProfile } from '../../data/kids.ts'
import type { KidTheme } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { FunctionError } from '../../lib/functions.ts'
import KidMain from '../../components/kid/KidMain.tsx'

/** After a failed sign-in (e.g. no network) the screen tries again by itself. */
const RETRY_MS = 15_000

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

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => {
      setError(null)
      setAttempt((a) => a + 1)
    }, RETRY_MS)
    return () => clearTimeout(timer)
  }, [error])

  if (!error) return <FullScreenLoader />
  return (
    <KidScreen>
      <p className="rounded-3xl border-4 border-kid-berry bg-kid-berry-light p-5 text-center text-xl font-semibold text-kid-berry">
        {errorMessage(error)}
      </p>
      <BigButton
        onClick={() => {
          setError(null)
          setAttempt((a) => a + 1)
        }}
      >
        Försök igen
      </BigButton>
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
    refetchInterval: (query) => (query.state.error ? RETRY_MS : false),
  })
  useHandleRevoked(error)

  if (isLoading) return <FullScreenLoader />

  if (selected) {
    return (
      <PinPad
        profile={selected}
        theme={data?.theme ?? null}
        onBack={() => {
          setSelected(null)
          refetch()
        }}
      />
    )
  }

  return (
    <KidScreen theme={data?.theme}>
      <div className="flex flex-col items-center gap-2 text-center">
        <StarIcon size={80} />
        <h1 className="text-5xl font-bold sm:text-6xl">Vem är du?</h1>
        <p className="text-2xl font-medium text-kid-muted">Tryck på din bild</p>
      </div>
      {error != null && (
        <p className="rounded-3xl border-4 border-kid-berry bg-kid-berry-light p-5 text-center text-xl font-semibold text-kid-berry">
          {errorMessage(error)}
        </p>
      )}
      {data && data.profiles.length === 0 && (
        <p className="text-center text-xl text-kid-muted">
          Inga barn har PIN-kod ännu. En vuxen kan sätta PIN-koder under Inställningar → Familj.
        </p>
      )}
      <div className="grid w-full grid-cols-2 gap-4 sm:gap-6">
        {data?.profiles.map((profile) => {
          const locked = !!profile.locked_until
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => setSelected(profile)}
              className={`flex flex-col items-center gap-3 rounded-[40px] border-[6px] px-3 py-6 ${
                locked ? 'border-dashed border-[#9AA3BA] bg-[#F2EEE3]' : 'kid-press border-kid-ink bg-white'
              }`}
            >
              <MemberAvatar member={profile} size={140} border />
              <span className={`text-3xl font-bold ${locked ? 'text-kid-muted' : ''}`}>{profile.display_name}</span>
              {locked && (
                <span className="text-center text-lg font-semibold text-kid-muted">
                  Vila en stund.
                  <br />
                  Försök igen kl. {format(new Date(profile.locked_until!), 'HH:mm')}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {error != null && <BigButton onClick={() => refetch()}>Försök igen</BigButton>}
    </KidScreen>
  )
}

const KEY_COLORS = ['#FFC53D', '#FF8A3D', '#5AB2FF', '#3DBE6E', '#B79CFF', '#FF8FB1', '#FFC53D', '#5AB2FF', '#3DBE6E']

function PinPad({ profile, theme, onBack }: { profile: KidProfile; theme: KidTheme | null; onBack: () => void }) {
  const { kidDevice } = useAuth()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(0)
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
      setShake((n) => n + 1)
      if (e instanceof FunctionError && e.code === 'wrong_pin') {
        setMessage(`Hoppsan! Fel kod. ${Number(e.data.attempts_left)} försök kvar.`)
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

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']

  return (
    <KidScreen theme={theme}>
      <button
        type="button"
        onClick={onBack}
        className="kid-press flex min-h-14 items-center gap-1 self-start rounded-2xl border-4 border-kid-ink bg-white px-4 text-xl font-semibold"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Byt profil
      </button>
      <div className="flex flex-col items-center gap-2 text-center">
        <MemberAvatar member={profile} size={120} border />
        <h1 className="text-4xl font-bold sm:text-5xl">Hej {profile.display_name}!</h1>
        <p className="text-2xl font-medium text-kid-muted">Skriv din hemliga kod</p>
      </div>
      <div key={shake} className={`flex gap-5 ${shake ? 'kid-shake' : ''}`} aria-label={`${pin.length} av 4 siffror`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-11 w-11 rounded-full border-[5px] border-kid-ink ${i < pin.length ? 'bg-kid-sky' : 'bg-white'}`} />
        ))}
      </div>
      <p role="alert" className="min-h-8 text-center text-2xl font-semibold text-kid-berry">
        {message}
      </p>
      <div className="grid w-full max-w-sm grid-cols-3 gap-4">
        {keys.map((key, i) =>
          key === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              disabled={busy}
              onClick={() => (key === 'del' ? setPin((p) => p.slice(0, -1)) : press(key))}
              aria-label={key === 'del' ? 'Sudda' : key}
              className="kid-press h-20 rounded-[28px] border-[5px] border-kid-ink text-4xl font-bold disabled:opacity-60 sm:h-24"
              style={{ backgroundColor: key === 'del' ? '#FFFFFF' : key === '0' ? '#FFC53D' : KEY_COLORS[i] }}
            >
              {key === 'del' ? '⌫' : key}
            </button>
          ),
        )}
      </div>
    </KidScreen>
  )
}

function lockedMessage(lockedUntil: string): string {
  return `Vila en stund och försök igen kl. ${format(new Date(lockedUntil), 'HH:mm')}.`
}

function BigButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="kid-press min-h-16 rounded-3xl border-4 border-kid-ink bg-kid-grass px-8 text-2xl font-bold text-white">
      {children}
    </button>
  )
}

/** Full-screen layout for the kids' screens, with a discreet adult login link. */
function KidScreen({ theme = null, children }: { theme?: KidTheme | null; children: ReactNode }) {
  const { setAdultLogin } = useAuth()
  return (
    <KidMain theme={theme}>
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 p-6">
        {children}
        <button type="button" onClick={() => setAdultLogin(true)} className="mt-6 min-h-11 text-base text-kid-muted underline">
          Vuxen? Logga in här
        </button>
      </div>
    </KidMain>
  )
}
