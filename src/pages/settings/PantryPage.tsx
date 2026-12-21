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
      <p className="mb-4 text-sm text-slate-600">
        Basvaror är sådant ni brukar ha hemma. De hamnar längst ner på inköpslistan under "Basvaror – har du
        hemma?".
      </p>
      {isLoading && <p className="text-slate-500">Laddar …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <div className="flex flex-col gap-4">
        {suggestions.length > 0 && (
          <Card>
            <h2 className="mb-2 font-semibold text-slate-900">Förslag</h2>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => add(s)}
                  disabled={addStaple.isPending}
                  className="rounded-full bg-white px-3 py-1 text-sm text-teal-800 ring-1 ring-teal-700"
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
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-teal-600"
            />
            <Button type="submit" disabled={!name.trim() || addStaple.isPending}>
              Lägg till
            </Button>
          </form>
          <ErrorText>{(addStaple.error || deleteStaple.error) && errorMessage(addStaple.error ?? deleteStaple.error)}</ErrorText>
        </Card>

        {staples && staples.length > 0 && (
          <Card className="divide-y divide-slate-100 p-0">
            {staples.map((staple) => (
              <div key={staple.id} className="flex items-center justify-between px-4 py-2">
                <span className="text-slate-900">{staple.name}</span>
                <button
                  type="button"
                  onClick={() => deleteStaple.mutate(staple.id)}
                  disabled={deleteStaple.isPending}
                  className="px-2 py-1 text-sm text-red-700"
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
