import { useState, type FormEvent } from 'react'
import { useAllowanceSettings, useSaveAllowance } from '../data/allowance.ts'
import { useMe } from '../data/members.ts'
import type { Member } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { Bone, Handoff, TextBone } from './Skeleton.tsx'
import { Button, ErrorText, SuccessText } from './ui.tsx'

// Settings → Family → a child: weekly allowance on/off, amount and points goal.
// Rule: reaching the goal gives the whole amount, otherwise 0 kr.
export default function AllowanceSection({ child }: { child: Member }) {
  const { data: settingsMap, isLoading } = useAllowanceSettings()
  return (
    <Handoff
      loading={isLoading}
      skeleton={
        <div className="flex flex-col gap-2 rounded-2xl bg-paper p-4">
          <h3 className="font-bold">Veckopeng</h3>
          <span>
            <TextBone className="w-44" />
          </span>
          <Bone className="h-12 rounded-2xl" />
        </div>
      }
    >
      <AllowanceForm key={child.id} child={child} initial={settingsMap?.get(child.id)} />
    </Handoff>
  )
}

function AllowanceForm({
  child,
  initial,
}: {
  child: Member
  initial: { weekly_amount: number; points_goal: number; active: boolean } | undefined
}) {
  const { data: me } = useMe()
  const save = useSaveAllowance()
  const [active, setActive] = useState(initial?.active ?? false)
  const [amount, setAmount] = useState(String(initial?.weekly_amount ?? 50))
  const [goal, setGoal] = useState(String(initial?.points_goal ?? 60))
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const amountValue = Number(amount.replace(',', '.'))
    const goalValue = Number(goal)
    if (!Number.isFinite(amountValue) || amountValue < 0) return setError('Beloppet måste vara 0 kr eller mer.')
    if (!Number.isInteger(goalValue) || goalValue < 1) return setError('Poängmålet måste vara ett heltal, minst 1.')
    setError(null)
    setSaved(false)
    save.mutate(
      { memberId: child.id, weeklyAmount: amountValue, pointsGoal: goalValue, active, updatedBy: me!.id },
      { onSuccess: () => setSaved(true) },
    )
  }

  const inputClass =
    'field w-full'

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 rounded-2xl bg-paper p-4">
      <h3 className="font-bold">Veckopeng</h3>
      <label className="flex items-center gap-2 text-ink">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-sage" />
        Veckopeng för {child.display_name}
      </label>
      {active && (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Belopp (kr/vecka)
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Poäng som krävs
            <input inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ''))} className={inputClass} />
          </label>
        </div>
      )}
      {active && (
        <p className="text-xs text-muted">
          Når {child.display_name} målet under veckan blir det hela beloppet, annars 0 kr.
        </p>
      )}
      <ErrorText>{error ?? (save.error && errorMessage(save.error))}</ErrorText>
      <SuccessText>{saved && 'Veckopengen är sparad.'}</SuccessText>
      <Button type="submit" variant="soft" disabled={save.isPending}>
        {save.isPending ? 'Sparar …' : 'Spara veckopeng'}
      </Button>
    </form>
  )
}
