import { useState, type FormEvent } from 'react'
import AllowanceSection from '../../components/AllowanceSection.tsx'
import InviteSection from '../../components/InviteSection.tsx'
import KidLoginSection from '../../components/KidLoginSection.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import MemberForm from '../../components/MemberForm.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { Bone, Handoff, RowsSkeleton } from '../../components/Skeleton.tsx'
import { Button, Card, ErrorText, SectionTitle, SuccessText, TextField } from '../../components/ui.tsx'
import {
  useAddChild,
  useDeleteMember,
  useInviteParent,
  useMe,
  useMembers,
  useParentInvites,
  useUpdateMember,
} from '../../data/members.ts'
import type { Member } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'

// Settings → Family: list, add, edit and remove family members, and invite a parent.
export default function FamilyPage() {
  const { data: me } = useMe()
  const { data: members, isLoading, error } = useMembers()
  const { data: invites, isLoading: invitesLoading } = useParentInvites()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const parents = members?.filter((m) => m.role === 'parent') ?? []
  const children = members?.filter((m) => m.role === 'child') ?? []

  return (
    <>
      <PageHeader title="Familj" backTo="/installningar" />
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <Handoff loading={isLoading || invitesLoading} skeleton={<FamilySkeleton />}>
        {members && (
          <div className="flex flex-col gap-4">
            <MemberSection
              title="Vuxna"
              members={parents}
              invites={invites}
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
                <h2 className="mb-3 text-lg font-bold tracking-tight">Lägg till barn</h2>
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
                Lägg till barn
              </Button>
            )}

            <Card>
              <h2 className="mb-1 text-lg font-bold tracking-tight">Bjud in en vuxen</h2>
              <p className="mb-3 text-sm text-muted">
                Den du bjuder in får ett mejl med en länk där hen väljer ett lösenord.
              </p>
              <InviteParentForm />
            </Card>
          </div>
        )}
      </Handoff>
    </>
  )
}

function FamilySkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {['Vuxna', 'Barn'].map((title) => (
        <section key={title}>
          <SectionTitle>{title}</SectionTitle>
          <RowsSkeleton rows={2} lead="h-11 w-11 rounded-full" twoLines={title === 'Barn'} trailing="h-3 w-12" />
        </section>
      ))}
      <Bone className="h-12 rounded-2xl" />
    </div>
  )
}

function MemberSection({
  title,
  members,
  invites,
  meId,
  editingId,
  setEditingId,
  emptyText,
}: {
  title: string
  members: Member[]
  /** Adults who have not joined yet (member id → email). */
  invites?: Map<string, string | null>
  meId: string | undefined
  editingId: string | null
  setEditingId: (id: string | null) => void
  emptyText?: string
}) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <Card className="divide-y divide-line">
        {members.length === 0 && <p className="px-4 py-3 text-muted">{emptyText}</p>}
        {members.map((member) =>
          editingId === member.id ? (
            <div key={member.id} className="p-4">
              <EditMember member={member} inviteEmail={invites?.get(member.id)} onDone={() => setEditingId(null)} />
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
                <span className="block font-semibold">
                  {member.display_name}
                  {member.id === meId && <span className="font-normal text-muted"> (du)</span>}
                </span>
                {member.role === 'child' && (
                  <span className="block text-sm text-muted">
                    {member.user_id ? 'Har inloggning' : 'Ingen inloggning'}
                  </span>
                )}
                {invites?.has(member.id) && (
                  <span className="block text-sm text-muted">Inbjuden, har inte gått med än</span>
                )}
              </span>
              <span className="text-[15px] font-semibold text-sage">Ändra</span>
            </button>
          ),
        )}
      </Card>
    </section>
  )
}

function EditMember({
  member,
  inviteEmail,
  onDone,
}: {
  member: Member
  /** Undefined when the person has joined; null when the invited address is unknown. */
  inviteEmail?: string | null
  onDone: () => void
}) {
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
      {inviteEmail !== undefined && <InviteSection member={member} email={inviteEmail} onRemoved={onDone} />}
      {member.role === 'child' && <AllowanceSection child={member} />}
      {member.role === 'child' && <KidLoginSection child={member} />}
      {canDelete && (
        <Button variant="danger" onClick={handleDelete} disabled={deleteMember.isPending}>
          {deleteMember.isPending ? 'Tar bort …' : `Ta bort ${member.display_name}`}
        </Button>
      )}
      {member.role === 'child' && member.user_id && (
        <p className="text-xs text-muted">Ta bort inloggningen först om du vill ta bort {member.display_name}.</p>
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
      <SuccessText>{sentTo && `Inbjudan är skickad till ${sentTo}. Den kan hamna i skräpposten.`}</SuccessText>
      <Button type="submit" disabled={invite.isPending}>
        {invite.isPending ? 'Skickar …' : 'Skicka inbjudan'}
      </Button>
    </form>
  )
}
