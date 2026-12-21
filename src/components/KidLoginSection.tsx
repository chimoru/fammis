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
        `Ta bort inloggningen för ${child.display_name}? Barnet kan inte logga in förrän du sätter en ny PIN-kod eller gör en enhet till barnets.`,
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
    <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3">
      <h3 className="font-semibold text-slate-900">Inloggning</h3>
      <p className="text-sm text-slate-600">{statusText}</p>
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
          className="min-h-11 w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base tracking-widest outline-none focus:border-teal-600"
        />
        <Button type="submit" disabled={pin.length !== 4 || setPin.isPending}>
          {setPin.isPending ? 'Sparar …' : status?.has_pin ? 'Byt' : 'Spara'}
        </Button>
      </form>
      <p className="text-xs text-slate-500">PIN-koden behövs bara på en delad enhet.</p>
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
