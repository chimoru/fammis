import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useMe } from '../data/members.ts'
import { errorMessage } from '../lib/errors.ts'
import {
  currentSubscription,
  disablePush,
  enablePush,
  isStandalone,
  PushPermissionError,
  pushSupported,
} from '../lib/push.ts'
import { Button, Card, ErrorText } from './ui.tsx'

type State = 'loading' | 'not-installed' | 'unsupported' | 'blocked' | 'off' | 'on'

// Settings → "Aktivera notiser". Shown only in the installed app (home screen);
// otherwise it explains how to add Fammis to the home screen.
export default function NotificationsCard() {
  const { data: me } = useMe()
  const [state, setState] = useState<State>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function check() {
      let next: State
      if (!isStandalone()) next = 'not-installed'
      else if (!pushSupported()) next = 'unsupported'
      else if (Notification.permission === 'denied') next = 'blocked'
      else next = (await currentSubscription()) ? 'on' : 'off'
      if (!cancelled) setState(next)
    }
    check()
    return () => {
      cancelled = true
    }
  }, [])

  async function turnOn() {
    setBusy(true)
    setError(null)
    try {
      await enablePush(me!.id)
      setState('on')
    } catch (e) {
      if (e instanceof PushPermissionError) setState(e.message === 'denied' ? 'blocked' : 'off')
      else setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    setError(null)
    try {
      await disablePush()
      setState('off')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold text-slate-900">🔔 Notiser</h2>
      {state === 'loading' && <p className="text-sm text-slate-500">Kontrollerar …</p>}
      {state === 'not-installed' && (
        <div className="text-sm text-slate-700">
          <p className="mb-2">Notiser fungerar bara när Fammis är tillagd på hemskärmen:</p>
          <ol className="list-decimal pl-5">
            <li>Öppna Fammis i Safari.</li>
            <li>Tryck på Dela (fyrkanten med pilen uppåt).</li>
            <li>Välj "Lägg till på hemskärmen".</li>
            <li>Öppna Fammis från hemskärmen och kom tillbaka hit.</li>
          </ol>
          <Link to="/installera" className="mt-2 inline-block text-teal-700 underline">
            Visa instruktionen med bilder
          </Link>
        </div>
      )}
      {state === 'unsupported' && <p className="text-sm text-slate-700">Den här enheten stöder inte notiser.</p>}
      {state === 'blocked' && (
        <p className="text-sm text-slate-700">
          Notiser är blockerade för Fammis. Slå på dem i enhetens Inställningar → Notiser → Fammis.
        </p>
      )}
      {state === 'off' && (
        <>
          <p className="text-sm text-slate-600">Få en notis när ett barn har gjort en uppgift som ska granskas.</p>
          <Button onClick={turnOn} disabled={busy}>
            {busy ? 'Aktiverar …' : 'Aktivera notiser'}
          </Button>
        </>
      )}
      {state === 'on' && (
        <>
          <p className="text-sm text-teal-800">✓ Notiser är på för den här enheten.</p>
          <Button variant="secondary" onClick={turnOff} disabled={busy}>
            Stäng av notiser
          </Button>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  )
}
