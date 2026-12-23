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
import { Card, ErrorText, IconTile, Switch } from './ui.tsx'

type State = 'loading' | 'not-installed' | 'unsupported' | 'blocked' | 'off' | 'on'

const STATE_TEXT: Record<State, string> = {
  loading: 'Kontrollerar …',
  'not-installed': 'Fungerar bara när Fammis är tillagd på hemskärmen:',
  unsupported: 'Den här enheten stöder inte notiser.',
  blocked: 'Blockerade för Fammis. Slå på dem i enhetens Inställningar → Notiser → Fammis.',
  off: 'Få en notis när ett barn har gjort en uppgift.',
  on: 'På för den här enheten',
}

// Settings → "Notiser". Shown only in the installed app (home screen);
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
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3.5">
        <IconTile name="bell" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Notiser</h2>
          <p className="text-sm text-muted">{STATE_TEXT[state]}</p>
        </div>
        {(state === 'on' || state === 'off') && (
          <Switch label="Notiser" checked={state === 'on'} onChange={state === 'on' ? turnOff : turnOn} disabled={busy} />
        )}
      </div>
      {state === 'not-installed' && (
        <div className="text-sm text-ink">
          <ol className="list-decimal pl-5">
            <li>Öppna Fammis i Safari.</li>
            <li>Tryck på Dela (fyrkanten med pilen uppåt).</li>
            <li>Välj "Lägg till på hemskärmen".</li>
            <li>Öppna Fammis från hemskärmen och kom tillbaka hit.</li>
          </ol>
          <Link to="/installera" className="mt-2 inline-block font-semibold text-sage">
            Visa instruktionen med bilder
          </Link>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  )
}
