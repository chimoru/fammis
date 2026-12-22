import { useState, type FormEvent } from 'react'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText } from '../../components/ui.tsx'
import { useMe } from '../../data/members.ts'
import {
  SUGGESTED_STAPLES,
  useAddPantryStaple,
  useDeletePantryStaple,
  usePantryStaples,
} from '../../data/pantry.ts'
import { errorMessage } from '../../lib/errors.ts'

// Settings → Pantry staples ("basvaror"): things you usually have at home.
// They are listed separately at the bottom of shopping lists.
export default function PantryPage() {
  const { data: me } = useMe()
  const { data: staples, isLoading, error } = usePantryStaples()
  const addStaple = useAddPantryStaple()
  const deleteStaple = useDeletePantryStaple()
  const [name, setName] = useState('')

  const existing = new Set(staples?.map((s) => s.name.toLowerCase()))
  const suggestions = SUGGESTED_STAPLES.filter((s) => !existing.has(s))

  function add(value: string) {
    const trimmed = value.trim()
    if (!trimmed || !me) return
    addStaple.mutate({ householdId: me.household_id, name: trimmed }, { onSuccess: () => setName('') })
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    add(name)
  }

  return (
    <>
      <PageHeader title="Basvaror" backTo="/installningar" />
      <p className="mb-4 text-sm text-muted">
        Basvaror är sådant ni brukar ha hemma. De hamnar längst ner på inköpslistan under "Basvaror".
      </p>
      {isLoading && <p className="text-muted">Laddar …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <div className="flex flex-col gap-4">
        {suggestions.length > 0 && (
          <Card>
            <h2 className="mb-3 text-lg font-bold tracking-tight">Förslag</h2>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => add(s)}
                  disabled={addStaple.isPending}
                  className="min-h-11 rounded-full bg-sage-soft px-4 text-[15px] font-medium text-sage"
                >
                  + {s}
                </button>
              ))}
            </div>
          </Card>
        )}

        <Card>
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              aria-label="Ny basvara"
              placeholder="Lägg till basvara"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              className="field w-0 flex-1"
            />
            <Button type="submit" disabled={!name.trim() || addStaple.isPending}>
              Lägg till
            </Button>
          </form>
          <ErrorText>{(addStaple.error || deleteStaple.error) && errorMessage(addStaple.error ?? deleteStaple.error)}</ErrorText>
        </Card>

        {staples && staples.length > 0 && (
          <Card className="divide-y divide-line">
            {staples.map((staple) => (
              <div key={staple.id} className="flex items-center justify-between py-1 pr-2 pl-4">
                <span className="text-ink">{staple.name}</span>
                <button
                  type="button"
                  onClick={() => deleteStaple.mutate(staple.id)}
                  disabled={deleteStaple.isPending}
                  className="min-h-11 px-2 text-[15px] font-semibold text-danger"
                >
                  Ta bort
                </button>
              </div>
            ))}
          </Card>
        )}
      </div>
    </>
  )
}
