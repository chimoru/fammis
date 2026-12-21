import { useState, type FormEvent } from 'react'
import AllowanceSection from '../../components/AllowanceSection.tsx'
import KidLoginSection from '../../components/KidLoginSection.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import MemberForm from '../../components/MemberForm.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText, SuccessText, TextField } from '../../components/ui.tsx'
import {
  useAddChild,
  useDeleteMember,
  useInviteParent,
  useMe,
  useMembers,
  useUpdateMember,
} from '../../data/members.ts'
import type { Member } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'

// Settings → Family: list, add, edit and remove family members, and invite a parent.
export default function FamilyPage() {
  const { data: me } = useMe()
  const { data: members, isLoading, error } = useMembers()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const parents = members?.filter((m) => m.role === 'parent') ?? []
  const children = members?.filter((m) => m.role === 'child') ?? []

  return (
    <>
      <PageHeader title="Familj" backTo="/installningar" />
      {isLoading && <p className="text-slate-500">Laddar …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      {members && (
        <div className="flex flex-col gap-6">
          <MemberSection
            title="Vuxna"
            members={parents}
            meId={me?.id}
            editingId={editingId}
            setEditingId={setEditingId}
          />

          <MemberSection
            title="Barn"
            members={children}
            meId={me?.id}
            editingId={editingId}
            setEditingId={setEditingId}
            emptyText="Inga barn tillagda ännu."
          />

          {adding ? (
            <Card>
              <h2 className="mb-3 font-semibold text-slate-900">Lägg till barn</h2>
              <AddChildForm
                householdId={me!.household_id}
                nextSortOrder={Math.max(0, ...members.map((m) => m.sort_order)) + 1}
                onDone={() => setAdding(false)}
              />
            </Card>
          ) : (
            <Button
              onClick={() => {
                setAdding(true)
                setEditingId(null)
              }}
            >
              + Lägg till barn
            </Button>
          )}

          <Card>
            <h2 className="mb-1 font-semibold text-slate-900">Bjud in en vuxen</h2>
            <p className="mb-3 text-sm text-slate-600">
              Den du bjuder in får ett mejl med en länk där hen väljer ett lösenord.
            </p>
            <InviteParentForm />
          </Card>
        </div>
      )}
    </>
  )
}

function MemberSection({
  title,
  members,
  meId,
  editingId,
  setEditingId,
  emptyText,
}: {
  title: string
  members: Member[]
  meId: string | undefined
  editingId: string | null
  setEditingId: (id: string | null) => void
  emptyText?: string
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">{title}</h2>
      <Card className="divide-y divide-slate-100 p-0">
        {members.length === 0 && <p className="px-4 py-3 text-slate-500">{emptyText}</p>}
        {members.map((member) =>
          editingId === member.id ? (
            <div key={member.id} className="p-4">
              <EditMember member={member} onDone={() => setEditingId(null)} />
            </div>
          ) : (
            <button
              key={member.id}
              type="button"
              onClick={() => setEditingId(member.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <MemberAvatar member={member} />
              <span className="flex-1">
                <span className="block font-medium text-slate-900">
                  {member.display_name}
                  {member.id === meId && <span className="font-normal text-slate-500"> (du)</span>}
                </span>
                {member.role === 'child' && (
                  <span className="block text-sm text-slate-500">
                    {member.user_id ? 'Har inloggning' : 'Ingen inloggning'}
                  </span>
                )}
              </span>
              <span className="text-sm text-teal-700">Ändra</span>
            </button>
          ),
        )}
      </Card>
    </section>
  )
}

function EditMember({ member, onDone }: { member: Member; onDone: () => void }) {
  const updateMember = useUpdateMember()
  const deleteMember = useDeleteMember()
  // Only children without a login can be removed (see RLS policy).
  const canDelete = member.role === 'child' && !member.user_id

  function handleDelete() {
    if (!window.confirm(`Ta bort ${member.display_name}? Det går inte att ångra.`)) return
    deleteMember.mutate(member.id, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-3">
      <MemberForm
        initial={member}
        submitLabel="Spara"
        busy={updateMember.isPending}
        onSubmit={(fields) => updateMember.mutate({ id: member.id, ...fields }, { onSuccess: onDone })}
        onCancel={onDone}
      />
      <ErrorText>
        {(updateMember.error || deleteMember.error) &&
          errorMessage(updateMember.error ?? deleteMember.error)}
      </ErrorText>
      {member.role === 'child' && <AllowanceSection child={member} />}
      {member.role === 'child' && <KidLoginSection child={member} />}
      {canDelete && (
        <Button variant="danger" onClick={handleDelete} disabled={deleteMember.isPending}>
          {deleteMember.isPending ? 'Tar bort …' : `Ta bort ${member.display_name}`}
        </Button>
      )}
      {member.role === 'child' && member.user_id && (
        <p className="text-xs text-slate-500">Ta bort inloggningen först om du vill ta bort {member.display_name}.</p>
      )}
    </div>
  )
}

function AddChildForm({
  householdId,
  nextSortOrder,
  onDone,
}: {
  householdId: string
  nextSortOrder: number
  onDone: () => void
}) {
  const addChild = useAddChild()
  return (
    <div className="flex flex-col gap-3">
      <MemberForm
        submitLabel="Lägg till"
        busy={addChild.isPending}
        onSubmit={(fields) =>
          addChild.mutate(
            { ...fields, household_id: householdId, sort_order: nextSortOrder },
            { onSuccess: onDone },
          )
        }
        onCancel={onDone}
      />
      <ErrorText>{addChild.error && errorMessage(addChild.error)}</ErrorText>
    </div>
  )
}

function InviteParentForm() {
  const invite = useInviteParent()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    invite.mutate(
      { email: trimmedEmail, displayName: name.trim() },
      {
        onSuccess: () => {
          setSentTo(trimmedEmail)
          setName('')
          setEmail('')
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <TextField
        label="Namn"
        required
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        label="E-postadress"
        type="email"
        inputMode="email"
        autoComplete="off"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <ErrorText>{invite.error && errorMessage(invite.error)}</ErrorText>
      <SuccessText>{sentTo && `Inbjudan är skickad till ${sentTo}.`}</SuccessText>
      <Button type="submit" disabled={invite.isPending}>
        {invite.isPending ? 'Skickar …' : 'Skicka inbjudan'}
      </Button>
    </form>
  )
}
