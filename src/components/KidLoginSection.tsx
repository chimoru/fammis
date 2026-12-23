import { format } from 'date-fns'
import { useState, type FormEvent } from 'react'
import { useKidLogins, useRemoveKidLogin, useSetKidPin } from '../data/kids.ts'
import type { Member } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { Button, ErrorText, SuccessText } from './ui.tsx'

// Settings → Family → a child: set/change the 4-digit PIN or remove the login.
export default function KidLoginSection({ child }: { child: Member }) {
  const { data: logins } = useKidLogins()
  const setPin = useSetKidPin()
  const removeLogin = useRemoveKidLogin()
  const [pin, setPinValue] = useState('')
  const [saved, setSaved] = useState(false)
  const status = logins?.get(child.id)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    setPin.mutate({ memberId: child.id, pin }, { onSuccess: () => { setPinValue(''); setSaved(true) } })
  }

  function handleRemove() {
    if (
      !window.confirm(
        `Ta bort inloggningen för ${child.display_name}? Barnet loggas ut på alla enheter, och barnets egen enhet måste kopplas på nytt under Barnens enhet.`,
      )
    )
      return
    removeLogin.mutate(child.id)
  }

  const statusText = !status?.has_login
    ? 'Ingen inloggning.'
    : status.locked_until
      ? `Låst efter för många fel försök, till kl. ${format(new Date(status.locked_until), 'HH:mm')}. En ny PIN-kod låser upp.`
      : status.has_pin
        ? 'Har PIN-kod.'
        : 'Har inloggning utan PIN-kod (ett barns enhet).'

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-paper p-4">
      <h3 className="font-bold">Inloggning</h3>
      <p className="text-sm text-muted">{statusText}</p>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          aria-label="PIN-kod, 4 siffror"
          placeholder={status?.has_pin ? 'Ny PIN-kod' : 'PIN-kod (4 siffror)'}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          pattern="\d{4}"
          maxLength={4}
          value={pin}
          onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ''))}
          className="field w-0 flex-1 tracking-widest"
        />
        <Button type="submit" disabled={pin.length !== 4 || setPin.isPending}>
          {setPin.isPending ? 'Sparar …' : status?.has_pin ? 'Byt' : 'Spara'}
        </Button>
      </form>
      <p className="text-xs text-muted">PIN-koden behövs bara på en delad enhet.</p>
      <SuccessText>{saved && 'PIN-koden är sparad.'}</SuccessText>
      <ErrorText>
        {(setPin.error || removeLogin.error) && errorMessage(setPin.error ?? removeLogin.error)}
      </ErrorText>
      {status?.has_login && (
        <Button type="button" variant="danger" onClick={handleRemove} disabled={removeLogin.isPending}>
          {removeLogin.isPending ? 'Tar bort …' : 'Ta bort inloggning'}
        </Button>
      )}
    </div>
  )
}
