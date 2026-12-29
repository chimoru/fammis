import { useState, type FormEvent } from 'react'
import { useInviteParent, useRemoveInvite } from '../data/members.ts'
import type { Member } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { Button, ErrorText, SuccessText, TextField } from './ui.tsx'

/** Send a new invite to, or take back the invite of, an adult who has not joined yet. */
export default function InviteSection({
  member,
  email,
  onRemoved,
}: {
  member: Member
  /** Null when the account is gone: the address must be typed again. */
  email: string | null
  onRemoved: () => void
}) {
  const invite = useInviteParent()
  const remove = useRemoveInvite()
  const [typedEmail, setTypedEmail] = useState('')
  const busy = invite.isPending || remove.isPending
  const error = invite.error ?? remove.error

  function handleSend(event: FormEvent) {
    event.preventDefault()
    remove.reset()
    invite.mutate({ email: email ?? typedEmail.trim(), displayName: member.display_name, memberId: member.id })
  }

  function handleRemove() {
    const consequence = email ? 'Länken i mejlet slutar fungera.' : 'Raden försvinner från listan.'
    if (!window.confirm(`Ta bort inbjudan till ${member.display_name}? ${consequence}`)) return
    invite.reset()
    remove.mutate(member.id, { onSuccess: onRemoved })
  }

  return (
    <form onSubmit={handleSend} className="flex flex-col gap-3 rounded-2xl bg-paper p-4">
      <div>
        <h3 className="font-bold">Inbjudan</h3>
        <p className="text-sm text-muted">
          {email
            ? `${member.display_name} är inbjuden via ${email} men har inte gått med än.`
            : `${member.display_name} har inte gått med än. Skriv e-postadressen för att skicka en ny inbjudan.`}
        </p>
      </div>
      {!email && (
        <TextField
          label="E-postadress"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          value={typedEmail}
          onChange={(e) => setTypedEmail(e.target.value)}
        />
      )}
      <ErrorText>{error && errorMessage(error)}</ErrorText>
      <SuccessText>
        {invite.isSuccess &&
          `En ny inbjudan är skickad till ${invite.variables.email}. Den kan hamna i skräpposten. Bara länken i det senaste mejlet fungerar.`}
      </SuccessText>
      <Button type="submit" disabled={busy}>
        {invite.isPending ? 'Skickar …' : 'Skicka ny inbjudan'}
      </Button>
      <Button type="button" variant="danger" onClick={handleRemove} disabled={busy}>
        {remove.isPending ? 'Tar bort …' : 'Ta bort inbjudan'}
      </Button>
    </form>
  )
}
