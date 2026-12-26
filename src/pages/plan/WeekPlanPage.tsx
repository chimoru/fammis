import { format, isSameDay } from 'date-fns'
import { useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import Icon from '../../components/Icon.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import RecipeImage from '../../components/RecipeImage.tsx'
import RecipePicker from '../../components/RecipePicker.tsx'
import Sheet from '../../components/Sheet.tsx'
import { Bone, Handoff, TextBone } from '../../components/Skeleton.tsx'
import { Button, ErrorText } from '../../components/ui.tsx'
import WeekNav from '../../components/WeekNav.tsx'
import {
  useClearMealPlanEntry,
  useCreateShoppingListFromWeek,
  useMealPlan,
  useMoveMealPlanEntry,
  useSetMealPlanEntry,
} from '../../data/mealPlan.ts'
import { useMe } from '../../data/members.ts'
import { useRecipeImageUrls } from '../../data/recipes.ts'
import { useShoppingLists } from '../../data/shopping.ts'
import type { MealPlanEntryWithRecipe } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { useDragToMove, type DragState } from '../../lib/useDragToMove.ts'
import { useToday } from '../../lib/useToday.ts'
import {
  dayLabel,
  fromDateKey,
  mondayOf,
  toDateKey,
  weekDays,
  weekdayShort,
  weekNumber,
  weekRangeLabel,
} from '../../lib/week.ts'

const DEFAULT_SERVINGS = 4

// Route: /veckoplan?vecka=2026-12-21 (Monday of the week; default: this week).
export default function WeekPlanPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const today = useToday()
  const param = params.get('vecka')
  const monday = mondayOf(param ? fromDateKey(param) : today)
  const weekStart = toDateKey(monday)
  const { data: entries, isLoading, error } = useMealPlan(weekStart)
  const { data: lists } = useShoppingLists()
  const createList = useCreateShoppingListFromWeek()
  const [pickingDate, setPickingDate] = useState<string | null>(null)
  const setEntry = useSetMealPlanEntry()
  const moveEntry = useMoveMealPlanEntry()
  const listRef = useRef<HTMLUListElement>(null)
  const { drag, landing, startPress } = useDragToMove(listRef, (from, to) => moveEntry.mutate({ weekStart, from, to }))

  const { data: imageUrls, isFetching: imagesLoading } = useRecipeImageUrls(entries?.map((e) => e.recipe?.image_path ?? null) ?? [])

  const plannedRecipes = entries?.filter((e) => e.recipe_id).length ?? 0
  const title = `Vecka ${weekNumber(monday)}`

  function handleCreateList() {
    const existing = lists?.some((l) => l.week_start === weekStart)
    if (existing && !window.confirm(`Det finns redan en inköpslista för ${title.toLowerCase()}. Skapa en ny ändå?`)) {
      return
    }
    createList.mutate(
      { weekStart, title: `${title} (${weekRangeLabel(monday)})` },
      { onSuccess: (id) => navigate(`/inkop/${id}`) },
    )
  }

  return (
    <>
      <PageHeader
        title="Veckoplan"
        pinned={<WeekNav monday={monday} today={today} onChange={(w) => setParams(w ? { vecka: w } : {})} />}
      />

      <ErrorText>{error && errorMessage(error)}</ErrorText>
      <ErrorText>{setEntry.error && errorMessage(setEntry.error)}</ErrorText>
      <ErrorText>{moveEntry.error && errorMessage(moveEntry.error)}</ErrorText>

      <Handoff loading={isLoading} skeleton={<WeekSkeleton />}>
        {entries && (
          <ul ref={listRef} className="flex flex-col gap-2.5">
            {weekDays(monday).map((day) => {
              const date = toDateKey(day)
              const entry = entries.find((e) => e.date === date)
              const imagePath = entry?.recipe?.image_path
              return (
                <DayCard
                  key={date}
                  date={date}
                  day={day}
                  isToday={isSameDay(day, today)}
                  entry={entry}
                  imageUrl={imagePath ? imageUrls?.get(imagePath) : undefined}
                  imagePending={!!imagePath && imagesLoading}
                  onPickRecipe={() => setPickingDate(date)}
                  drag={drag}
                  landFrom={landing[date]}
                  onPress={(event) => startPress(event, date)}
                />
              )
            })}
          </ul>
        )}
        {entries?.some((e) => e.recipe_id || e.free_text) && (
          <p className="mt-3 text-center text-sm text-muted">Håll in en middag och dra den för att byta dag.</p>
        )}
      </Handoff>

      <div className="mt-4 flex flex-col gap-2">
        <ErrorText>{createList.error && errorMessage(createList.error)}</ErrorText>
        <Button className="min-h-14 text-[17px]" onClick={handleCreateList} disabled={plannedRecipes === 0 || createList.isPending}>
          <Icon name="cart" />
          {createList.isPending ? 'Skapar …' : 'Skapa inköpslista'}
        </Button>
        {plannedRecipes === 0 && entries && (
          <p className="text-center text-sm text-muted">Välj minst ett recept för att kunna skapa en inköpslista.</p>
        )}
      </div>

      {pickingDate && (
        <RecipePicker
          title={`Middag ${dayLabel(fromDateKey(pickingDate))}`}
          onClose={() => setPickingDate(null)}
          onPick={(recipe) => {
            setEntry.mutate({
              householdId: me!.household_id,
              date: pickingDate,
              recipeId: recipe.id,
              freeText: null,
              servings: recipe.servings ?? DEFAULT_SERVINGS,
            })
            setPickingDate(null)
          }}
        />
      )}
    </>
  )
}

function WeekSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-2.5">
        {['w-40', 'w-32', 'w-44', 'w-36', 'w-28', 'w-40', 'w-32'].map((width, i) => (
          <div key={i} className="flex items-center gap-2.5 rounded-3xl bg-white p-2.5 shadow-card">
            <Bone className="h-13 w-11 rounded-2xl" />
            <Bone className="h-14 w-14" />
            <span className="min-w-0 flex-1">
              <span className="block leading-tight">
                <TextBone className={width} />
              </span>
              <span className="mt-1 block text-sm">
                <TextBone className="w-20" />
              </span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-sm">
        <TextBone className="w-64" />
      </p>
    </>
  )
}

function DayCard({
  date,
  day,
  isToday,
  entry,
  imageUrl,
  imagePending,
  onPickRecipe,
  drag,
  landFrom,
  onPress,
}: {
  date: string
  day: Date
  isToday: boolean
  entry: MealPlanEntryWithRecipe | undefined
  imageUrl: string | undefined
  imagePending: boolean
  onPickRecipe: () => void
  drag: DragState | null
  /** Just dropped: where the dinner starts before it glides to this day (px). */
  landFrom: number | undefined
  onPress: (event: PointerEvent) => void
}) {
  const { data: me } = useMe()
  const setEntry = useSetMealPlanEntry()
  const clearEntry = useClearMealPlanEntry()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingText, setEditingText] = useState(false)
  const [text, setText] = useState('')
  const busy = setEntry.isPending || clearEntry.isPending
  const error = setEntry.error ?? clearEntry.error
  const recipe = entry?.recipe
  const servings = entry?.servings ?? DEFAULT_SERVINGS
  const label = dayLabel(day)

  function startEditingText() {
    setMenuOpen(false)
    setText(entry?.free_text ?? '')
    setEditingText(true)
  }

  function saveText(event: FormEvent) {
    event.preventDefault()
    const value = text.trim()
    if (!value) return
    setEntry.mutate(
      { householdId: me!.household_id, date, recipeId: null, freeText: value, servings: null },
      { onSuccess: () => setEditingText(false) },
    )
  }

  function changeServings(delta: number) {
    if (!entry?.recipe_id) return
    const next = Math.min(100, Math.max(1, servings + delta))
    setEntry.mutate({ householdId: me!.household_id, date, recipeId: entry.recipe_id, freeText: null, servings: next })
  }

  const dayBadge = (
    <span
      className={`flex h-13 w-11 shrink-0 flex-col items-center justify-center rounded-2xl leading-tight ${isToday ? 'bg-sage text-white' : ''}`}
    >
      <span className="sr-only">
        {label}
        {isToday && ', i dag'}
      </span>
      <span className={`text-[13px] font-medium ${isToday ? '' : 'text-muted'}`} aria-hidden>
        {weekdayShort(day)}
      </span>
      <span className="text-[19px] font-bold" aria-hidden>
        {format(day, 'd')}
      </span>
    </span>
  )

  // While dragging, the dinners move and the weekdays stay where they are.
  const held = drag?.from === date
  const contentClass = held
    ? 'relative z-20 scale-[1.03] rounded-2xl bg-white shadow-lift'
    : drag
      ? 'relative z-10 transition-[translate] duration-200 motion-reduce:transition-none'
      : landFrom !== undefined
        ? 'drag-land relative z-10'
        : ''
  const contentStyle: CSSProperties | undefined = drag
    ? { translate: `0 ${drag.offsets[date] ?? 0}px` }
    : landFrom !== undefined
      ? ({ '--land-from': `${landFrom}px` } as CSSProperties)
      : undefined
  const targetRing = drag?.to === date ? 'ring-2 ring-sage' : ''

  const stepButton = 'flex h-11 w-11 items-center justify-center rounded-xl bg-white text-sage disabled:opacity-50'

  return (
    <li data-drag-key={date}>
      {editingText ? (
        <form onSubmit={saveText} className="flex flex-col gap-2 rounded-3xl bg-white p-2.5 shadow-card">
          <div className="flex items-center gap-2.5">
            {dayBadge}
            <input
              autoFocus
              aria-label="Fritext"
              placeholder='T.ex. "Rester" eller "Pizza ute"'
              value={text}
              maxLength={100}
              onChange={(e) => setText(e.target.value)}
              className="field w-0 flex-1"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={!text.trim() || busy}>
              Spara
            </Button>
            <Button type="button" className="flex-1" variant="secondary" onClick={() => setEditingText(false)}>
              Avbryt
            </Button>
          </div>
        </form>
      ) : entry && (recipe || entry.free_text) ? (
        <div
          onPointerDown={(e) => !(e.target as Element).closest('button') && onPress(e)}
          className={`hold-to-drag flex items-center gap-2.5 rounded-3xl bg-white py-2.5 pr-1 pl-2.5 shadow-card ${targetRing}`}
        >
          {dayBadge}
          {recipe ? (
            <Link to={`/recept/${recipe.id}`} data-drag-content style={contentStyle} className={`flex min-w-0 flex-1 items-center gap-2.5 ${contentClass}`}>
              <RecipeImage url={imageUrl} pending={imagePending} title="" shape="h-14 w-14" className="shrink-0 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 leading-tight font-semibold">{recipe.title}</span>
                <span className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <Icon name="users" size={15} />
                  {servings} {servings === 1 ? 'portion' : 'portioner'}
                </span>
              </span>
            </Link>
          ) : (
            <span
              data-drag-content
              style={contentStyle}
              className={`flex min-h-14 min-w-0 flex-1 items-center leading-tight font-semibold ${contentClass} ${held ? 'px-3' : ''}`}
            >
              <span className="min-w-0 break-words">{entry.free_text}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            disabled={busy && !menuOpen}
            aria-label={`Ändra ${label}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center text-muted"
          >
            <Icon name="more" />
          </button>
        </div>
      ) : (
        <div className={`flex items-center gap-2.5 rounded-3xl border-[1.5px] border-dashed border-line-strong p-2.5 ${targetRing}`}>
          {dayBadge}
          <div data-drag-content style={contentStyle} className={`flex min-w-0 flex-1 gap-2.5 ${contentClass}`}>
            <Button type="button" variant="soft" className="flex-1 px-2! text-[15px]" onClick={onPickRecipe} disabled={busy}>
              Välj recept
            </Button>
            <Button type="button" variant="secondary" className="flex-1 px-2! text-[15px]" onClick={startEditingText} disabled={busy}>
              Skriv fritt
            </Button>
          </div>
        </div>
      )}

      {!menuOpen && error && (
        <div className="mt-1">
          <ErrorText>{errorMessage(error)}</ErrorText>
        </div>
      )}

      {menuOpen && entry && (
        <Sheet title={label} onClose={() => setMenuOpen(false)}>
          {recipe && (
            <div className="flex items-center justify-between rounded-2xl bg-paper py-2 pr-2 pl-4">
              <span className="font-semibold">Portioner</span>
              <span className="flex items-center">
                <button type="button" onClick={() => changeServings(-1)} disabled={busy || servings <= 1} className={stepButton} aria-label="Färre portioner">
                  <Icon name="minus" />
                </button>
                <span className="min-w-12 text-center text-lg font-bold tabular-nums" aria-live="polite">
                  {servings}
                </span>
                <button type="button" onClick={() => changeServings(1)} disabled={busy} className={stepButton} aria-label="Fler portioner">
                  <Icon name="plus" />
                </button>
              </span>
            </div>
          )}
          <Button
            type="button"
            variant="soft"
            disabled={busy}
            onClick={() => {
              setMenuOpen(false)
              onPickRecipe()
            }}
          >
            {recipe ? 'Byt recept' : 'Välj recept'}
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={startEditingText}>
            {recipe ? 'Skriv fritt' : 'Ändra text'}
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={busy}
            onClick={() => clearEntry.mutate(date, { onSuccess: () => setMenuOpen(false) })}
          >
            Rensa dagen
          </Button>
          <ErrorText>{error && errorMessage(error)}</ErrorText>
        </Sheet>
      )}
    </li>
  )
}
