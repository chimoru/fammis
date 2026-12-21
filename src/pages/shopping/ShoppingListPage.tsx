import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText } from '../../components/ui.tsx'
import { usePantryStaples } from '../../data/pantry.ts'
import {
  useAddItem,
  useDeleteItem,
  useDeleteList,
  useShoppingList,
  useShoppingListRealtime,
  useToggleItem,
} from '../../data/shopping.ts'
import { normalizeName } from '../../data/shoppingList.ts'
import type { ShoppingListItem } from '../../data/types.ts'
import { formatAmount } from '../../data/units.ts'
import { errorMessage } from '../../lib/errors.ts'

export default function ShoppingListPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: list, isLoading, error } = useShoppingList(id)
  const { data: staples = [] } = usePantryStaples()
  useShoppingListRealtime(id)
  const toggle = useToggleItem(id ?? '')
  const deleteItem = useDeleteItem()
  const deleteList = useDeleteList()

  if (isLoading) return <p className="text-slate-500">Laddar …</p>
  if (error) return <ErrorText>{errorMessage(error)}</ErrorText>
  if (!list) {
    return (
      <>
        <PageHeader title="Listan finns inte" backTo="/inkop" />
        <p className="text-slate-600">Den kan ha tagits bort.</p>
      </>
    )
  }

  // Generated items that are pantry staples go to a collapsed section at the bottom.
  const stapleNames = new Set(staples.map((s) => normalizeName(s.name)))
  const isStaple = (item: ShoppingListItem) => item.source === 'plan' && stapleNames.has(normalizeName(item.name))
  const items = list.shopping_list_items
  const toBuy = items.filter((i) => !isStaple(i) && !i.checked)
  const bought = items.filter((i) => !isStaple(i) && i.checked)
  const stapleItems = items.filter(isStaple)
  const nextPosition = Math.max(-1, ...items.map((i) => i.position)) + 1

  function handleDeleteList() {
    if (!window.confirm(`Ta bort listan "${list!.title}"? Det går inte att ångra.`)) return
    deleteList.mutate(list!.id, { onSuccess: () => navigate('/inkop', { replace: true }) })
  }

  const row = (item: ShoppingListItem) => (
    <ItemRow
      key={item.id}
      item={item}
      onToggle={() => toggle.mutate({ id: item.id, checked: !item.checked })}
      onDelete={item.source === 'manual' ? () => deleteItem.mutate(item.id) : undefined}
    />
  )

  return (
    <>
      <PageHeader title={list.title} backTo="/inkop" />
      <ErrorText>
        {(toggle.error || deleteItem.error) && errorMessage(toggle.error ?? deleteItem.error)}
      </ErrorText>

      <AddItemForm listId={list.id} position={nextPosition} />

      <Card className="mt-3 divide-y divide-slate-100 p-0">
        {toBuy.length === 0 && (
          <p className="px-4 py-3 text-slate-500">{items.length ? 'Allt är avbockat! 🎉' : 'Listan är tom.'}</p>
        )}
        {toBuy.map(row)}
      </Card>

      {bought.length > 0 && (
        <>
          <h2 className="mt-4 mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Avbockat ({bought.length})
          </h2>
          <Card className="divide-y divide-slate-100 p-0">{bought.map(row)}</Card>
        </>
      )}

      {stapleItems.length > 0 && (
        <details className="mt-4 rounded-2xl bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3 font-medium text-slate-700">
            Basvaror – har du hemma? ({stapleItems.length})
          </summary>
          <div className="divide-y divide-slate-100 border-t border-slate-100">{stapleItems.map(row)}</div>
        </details>
      )}

      <div className="mt-6">
        <ErrorText>{deleteList.error && errorMessage(deleteList.error)}</ErrorText>
        <Button variant="danger" className="w-full" onClick={handleDeleteList} disabled={deleteList.isPending}>
          Ta bort listan
        </Button>
      </div>
    </>
  )
}

function ItemRow({
  item,
  onToggle,
  onDelete,
}: {
  item: ShoppingListItem
  onToggle: () => void
  onDelete?: () => void
}) {
  const amount = [formatAmount(item.amount), item.unit].filter(Boolean).join(' ')
  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={item.checked}
        className="flex min-h-12 flex-1 items-center gap-3 px-4 py-2 text-left"
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${
            item.checked ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300'
          }`}
          aria-hidden
        >
          {item.checked && '✓'}
        </span>
        <span className={`flex-1 ${item.checked ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
          {amount && <span className="font-medium tabular-nums">{amount} </span>}
          {item.name}
          {item.note && <span className="text-slate-500">, {item.note}</span>}
        </span>
      </button>
      {onDelete && (
        <button type="button" onClick={onDelete} className="px-4 py-2 text-slate-400" aria-label={`Ta bort ${item.name}`}>
          ✕
        </button>
      )}
    </div>
  )
}

function AddItemForm({ listId, position }: { listId: string; position: number }) {
  const addItem = useAddItem(listId)
  const [name, setName] = useState('')

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    addItem.mutate({ name, position }, { onSuccess: () => setName('') })
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        aria-label="Lägg till vara"
        placeholder="Lägg till vara"
        value={name}
        maxLength={200}
        onChange={(e) => setName(e.target.value)}
        className="min-h-11 w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-teal-600"
      />
      <Button type="submit" disabled={!name.trim() || addItem.isPending}>
        Lägg till
      </Button>
      <ErrorText>{addItem.error && errorMessage(addItem.error)}</ErrorText>
    </form>
  )
}
