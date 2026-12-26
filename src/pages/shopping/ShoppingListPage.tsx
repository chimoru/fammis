import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Icon from '../../components/Icon.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import Sheet from '../../components/Sheet.tsx'
import { Bone, Handoff, RowsSkeleton, TextBone } from '../../components/Skeleton.tsx'
import { Button, Card, ErrorText, SectionTitle } from '../../components/ui.tsx'
import { usePantryStaples } from '../../data/pantry.ts'
import {
  useAddItem,
  useDeleteItem,
  useDeleteList,
  useShoppingList,
  useShoppingListRealtime,
  useToggleItem,
} from '../../data/shopping.ts'
import { groupByCategory } from '../../data/shoppingCategories.ts'
import { normalizeName } from '../../data/shoppingList.ts'
import type { PantryStaple, ShoppingListItem, ShoppingListWithItems } from '../../data/types.ts'
import { formatAmount } from '../../data/units.ts'
import { errorMessage } from '../../lib/errors.ts'
import { dayLabel, fromDateKey } from '../../lib/week.ts'

export default function ShoppingListPage() {
  const { id } = useParams()
  const { data: list, isLoading, error } = useShoppingList(id)
  const { data: staples = [], isLoading: staplesLoading } = usePantryStaples()
  useShoppingListRealtime(id)

  return (
    <Handoff loading={isLoading || staplesLoading} skeleton={<ListSkeleton />}>
      <ListContent id={id} list={list} staples={staples} error={error} />
    </Handoff>
  )
}

function ListSkeleton() {
  return (
    <>
      <PageHeader
        title={<TextBone className="w-52" />}
        backTo="/inkop"
        pinned={
          <>
            <div className="flex items-center gap-3">
              <Bone className="h-2.5 flex-1 rounded-full" />
              <span className="text-[15px]">
                <TextBone className="w-14" />
              </span>
            </div>
            <Bone className="h-14.5 rounded-2xl bg-white" />
          </>
        }
      />
      <div className="flex flex-col gap-4">
        {[3, 4, 2].map((rows) => (
          <div key={rows}>
            <p className="mb-1.5 px-1">
              <TextBone className="w-28" />
            </p>
            <RowsSkeleton rows={rows} lead="h-6.5 w-6.5 rounded-full" twoLines={false} trailing="h-3 w-10" rowClass="min-h-12.5 gap-3.5 px-4.5 py-2" />
          </div>
        ))}
      </div>
    </>
  )
}

function ListContent({
  id,
  list,
  staples,
  error,
}: {
  id: string | undefined
  list: ShoppingListWithItems | null | undefined
  staples: PantryStaple[]
  error: Error | null
}) {
  const navigate = useNavigate()
  const toggle = useToggleItem(id ?? '')
  const deleteItem = useDeleteItem()
  const deleteList = useDeleteList()
  const [recipesFor, setRecipesFor] = useState<ShoppingListItem | null>(null)

  if (error) return <ErrorText>{errorMessage(error)}</ErrorText>
  if (!list) {
    return (
      <>
        <PageHeader title="Listan finns inte" backTo="/inkop" />
        <p className="text-muted">Den kan ha tagits bort.</p>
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
  const checkedCount = items.filter((i) => i.checked).length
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
      onShowRecipes={item.used_in?.length ? () => setRecipesFor(item) : undefined}
    />
  )

  return (
    <>
      <PageHeader
        title={list.title}
        backTo="/inkop"
        pinned={
          <>
            <ErrorText>
              {(toggle.error || deleteItem.error) && errorMessage(toggle.error ?? deleteItem.error)}
            </ErrorText>
            {items.length > 0 && (
              <div className="flex items-center gap-3">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-sand" aria-hidden>
                  <div className="h-full bg-sage transition-[width]" style={{ width: `${(checkedCount / items.length) * 100}%` }} />
                </div>
                <span className="text-[15px] text-muted">
                  <strong className="text-ink">{checkedCount}</strong> av {items.length}
                </span>
              </div>
            )}
            <AddItemForm listId={list.id} position={nextPosition} />
          </>
        }
      />

      {toBuy.length === 0 && (
        <Card className="px-4 py-3 text-muted">{items.length ? 'Allt är avbockat!' : 'Listan är tom.'}</Card>
      )}
      <div className="flex flex-col gap-4">
        {groupByCategory(toBuy).map((group) => (
          <div key={group.key}>
            <h2 className="mb-1.5 px-1 font-bold tracking-tight">{group.label}</h2>
            <Card className="divide-y divide-line">{group.items.map(row)}</Card>
          </div>
        ))}
      </div>

      {bought.length > 0 && (
        <>
          <div className="mt-3">
            <SectionTitle>Avbockat ({bought.length})</SectionTitle>
          </div>
          <Card className="divide-y divide-line">{bought.map(row)}</Card>
        </>
      )}

      {stapleItems.length > 0 && (
        <details className="group mt-4 rounded-3xl bg-sand">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4.5 py-3 [&::-webkit-details-marker]:hidden">
            <span className="flex-1">
              <span className="block font-semibold">Basvaror</span>
              <span className="block text-[15px] text-muted">
                {stapleItems.length} {stapleItems.length === 1 ? 'sak' : 'saker'}, har du hemma?
              </span>
            </span>
            <Icon name="chevronDown" className="transition group-open:rotate-180" />
          </summary>
          <div className="divide-y divide-line overflow-hidden rounded-3xl bg-white shadow-card">{stapleItems.map(row)}</div>
        </details>
      )}

      <div className="mt-4">
        <ErrorText>{deleteList.error && errorMessage(deleteList.error)}</ErrorText>
        <Button variant="danger" className="w-full" onClick={handleDeleteList} disabled={deleteList.isPending}>
          Ta bort listan
        </Button>
      </div>

      {recipesFor && <ItemRecipesSheet item={recipesFor} onClose={() => setRecipesFor(null)} />}
    </>
  )
}

/** "2 dl", or an empty string without an amount. */
function amountLabel({ amount, unit }: { amount: number | null; unit: string | null }): string {
  return [formatAmount(amount), unit].filter(Boolean).join(' ')
}

/** Which dinners the item is for, and how much each of them needs. */
function ItemRecipesSheet({ item, onClose }: { item: ShoppingListItem; onClose: () => void }) {
  return (
    <Sheet title={item.name} onClose={onClose}>
      <p className="-mt-2 text-[15px] text-muted">Används till</p>
      <ul className="flex max-h-[55dvh] flex-col gap-2 overflow-y-auto">
        {item.used_in?.map((use, index) => (
          <li key={index}>
            <Link to={`/recept/${use.recipe_id}`} className="flex min-h-14 items-center gap-3 rounded-2xl bg-paper py-2.5 pr-3 pl-4">
              <span className="min-w-0 flex-1">
                <span className="block leading-tight font-semibold break-words">{use.title}</span>
                <span className="mt-0.5 block text-sm text-muted first-letter:uppercase">{dayLabel(fromDateKey(use.date))}</span>
              </span>
              <span className="shrink-0 text-[15px] text-muted tabular-nums">{amountLabel(use)}</span>
              <Icon name="chevronRight" size={18} className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

function ItemRow({
  item,
  onToggle,
  onDelete,
  onShowRecipes,
}: {
  item: ShoppingListItem
  onToggle: () => void
  onDelete?: () => void
  onShowRecipes?: () => void
}) {
  const amount = amountLabel(item)
  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={item.checked}
        className="flex min-h-12.5 min-w-0 flex-1 items-center gap-3.5 px-4.5 py-2 text-left"
      >
        <span
          className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full ${
            item.checked ? 'bg-sage text-white' : 'border-2 border-line-strong'
          }`}
          aria-hidden
        >
          {item.checked && <Icon name="check" size={17} />}
        </span>
        <span className={`min-w-0 flex-1 font-medium break-words ${item.checked ? 'text-muted' : ''}`}>
          <span className={`inline-block first-letter:uppercase ${item.checked ? 'line-through' : ''}`}>{item.name}</span>
          {item.note && <span className="font-normal text-muted">, {item.note}</span>}
        </span>
        {amount && <span className="shrink-0 text-[15px] text-muted tabular-nums">{amount}</span>}
      </button>
      {onShowRecipes && (
        <button type="button" onClick={onShowRecipes} className="mr-1 flex h-11 w-11 shrink-0 items-center justify-center text-sage" aria-label={`Visa recept för ${item.name}`}>
          <Icon name="book" size={20} />
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} className="flex h-11 w-11 shrink-0 items-center justify-center text-muted" aria-label={`Ta bort ${item.name}`}>
          <Icon name="close" size={18} />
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
    <>
      <form onSubmit={handleSubmit} className="field flex items-center gap-2 border-transparent! py-1.5 pr-1.5! focus-within:border-sage!">
        <input
          aria-label="Lägg till vara"
          placeholder="Lägg till vara"
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
          className="w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          aria-label="Lägg till"
          disabled={!name.trim() || addItem.isPending}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sage text-white disabled:opacity-50"
        >
          <Icon name="plus" />
        </button>
      </form>
      <ErrorText>{addItem.error && errorMessage(addItem.error)}</ErrorText>
    </>
  )
}
