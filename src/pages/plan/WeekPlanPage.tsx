import { addWeeks, isSameDay } from 'date-fns'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import RecipePicker from '../../components/RecipePicker.tsx'
import { Button, Card, ErrorText } from '../../components/ui.tsx'
import {
  useClearMealPlanEntry,
  useCreateShoppingListFromWeek,
  useMealPlan,
  useSetMealPlanEntry,
} from '../../data/mealPlan.ts'
import { useMe } from '../../data/members.ts'
import { useShoppingLists } from '../../data/shopping.ts'
import type { MealPlanEntryWithRecipe } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import {
  dayLabel,
  fromDateKey,
  mondayOf,
  toDateKey,
  weekDays,
  weekNumber,
  weekRangeLabel,
} from '../../lib/week.ts'

const DEFAULT_SERVINGS = 4

// Route: /veckoplan?vecka=2026-12-21 (Monday of the week; default: this week).
export default function WeekPlanPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { data: me } = useMe()
  // Read "today" once per visit so it does not change between re-renders.
  const [today] = useState(() => new Date())
  const param = params.get('vecka')
  const monday = mondayOf(param ? fromDateKey(param) : today)
  const weekStart = toDateKey(monday)
  const { data: entries, isLoading, error } = useMealPlan(weekStart)
  const { data: lists } = useShoppingLists()
  const createList = useCreateShoppingListFromWeek()
  const [pickingDate, setPickingDate] = useState<string | null>(null)
  const setEntry = useSetMealPlanEntry()

  const isCurrentWeek = isSameDay(monday, mondayOf(today))
  const plannedRecipes = entries?.filter((e) => e.recipe_id).length ?? 0
  const title = `Vecka ${weekNumber(monday)}`

  function goToWeek(delta: number) {
    setParams({ vecka: toDateKey(addWeeks(monday, delta)) })
  }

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
      <PageHeader title="Veckoplan" />

      <div className="mb-4 flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm">
        <button type="button" onClick={() => goToWeek(-1)} className="h-11 w-11 rounded-xl text-2xl text-teal-700" aria-label="Föregående vecka">
          ‹
        </button>
        <div className="text-center">
          <div className="font-semibold text-slate-900">{title}</div>
          <div className="text-sm text-slate-500">{weekRangeLabel(monday)}</div>
          {!isCurrentWeek && (
            <button type="button" onClick={() => setParams({})} className="text-sm text-teal-700 underline">
              Till denna vecka
            </button>
          )}
        </div>
        <button type="button" onClick={() => goToWeek(1)} className="h-11 w-11 rounded-xl text-2xl text-teal-700" aria-label="Nästa vecka">
          ›
        </button>
      </div>

      {isLoading && <p className="text-slate-500">Laddar …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>
      <ErrorText>{setEntry.error && errorMessage(setEntry.error)}</ErrorText>

      {entries && (
        <ul className="flex flex-col gap-2">
          {weekDays(monday).map((day) => {
            const date = toDateKey(day)
            return (
              <DayCard
                key={date}
                date={date}
                label={dayLabel(day)}
                isToday={isSameDay(day, today)}
                entry={entries.find((e) => e.date === date)}
                onPickRecipe={() => setPickingDate(date)}
              />
            )
          })}
        </ul>
      )}

      <div className="mt-4 flex flex-col gap-2">
        <ErrorText>{createList.error && errorMessage(createList.error)}</ErrorText>
        <Button onClick={handleCreateList} disabled={plannedRecipes === 0 || createList.isPending}>
          {createList.isPending ? 'Skapar …' : '🛒 Skapa inköpslista'}
        </Button>
        {plannedRecipes === 0 && entries && (
          <p className="text-center text-sm text-slate-500">Välj minst ett recept för att kunna skapa en inköpslista.</p>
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

function DayCard({
  date,
  label,
  isToday,
  entry,
  onPickRecipe,
}: {
  date: string
  label: string
  isToday: boolean
  entry: MealPlanEntryWithRecipe | undefined
  onPickRecipe: () => void
}) {
  const { data: me } = useMe()
  const setEntry = useSetMealPlanEntry()
  const clearEntry = useClearMealPlanEntry()
  const [editingText, setEditingText] = useState(false)
  const [text, setText] = useState('')
  const busy = setEntry.isPending || clearEntry.isPending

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
    const next = Math.min(100, Math.max(1, (entry.servings ?? DEFAULT_SERVINGS) + delta))
    setEntry.mutate({ householdId: me!.household_id, date, recipeId: entry.recipe_id, freeText: null, servings: next })
  }

  const hasRecipe = !!entry?.recipe
  const hasText = !!entry?.free_text

  return (
    <li>
      <Card className={`p-3 ${isToday ? 'ring-2 ring-teal-600' : ''}`}>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-sm font-semibold text-slate-500 first-letter:uppercase">{label}</span>
          {isToday && <span className="text-xs font-semibold text-teal-700">I dag</span>}
        </div>

        {editingText ? (
          <form onSubmit={saveText} className="flex gap-2">
            <input
              autoFocus
              aria-label="Fritext"
              placeholder='T.ex. "Rester" eller "Pizza ute"'
              value={text}
              maxLength={100}
              onChange={(e) => setText(e.target.value)}
              className="min-h-11 w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-teal-600"
            />
            <Button type="submit" disabled={!text.trim() || busy}>
              Spara
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditingText(false)}>
              Avbryt
            </Button>
          </form>
        ) : hasRecipe ? (
          <div className="flex items-center gap-2">
            <Link to={`/recept/${entry!.recipe!.id}`} className="min-w-0 flex-1 truncate font-medium text-slate-900 underline decoration-slate-300">
              {entry!.recipe!.title}
            </Link>
            <div className="flex items-center rounded-xl ring-1 ring-slate-300" aria-label="Portioner">
              <button type="button" onClick={() => changeServings(-1)} disabled={busy} className="h-9 w-8 text-lg text-teal-700" aria-label="Färre portioner">
                −
              </button>
              <span className="min-w-8 text-center text-sm tabular-nums">{entry!.servings ?? DEFAULT_SERVINGS} p</span>
              <button type="button" onClick={() => changeServings(1)} disabled={busy} className="h-9 w-8 text-lg text-teal-700" aria-label="Fler portioner">
                +
              </button>
            </div>
          </div>
        ) : hasText ? (
          <p className="font-medium text-slate-900">{entry!.free_text}</p>
        ) : (
          <p className="text-slate-400">Ingen middag planerad</p>
        )}

        {!editingText && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <button type="button" onClick={onPickRecipe} disabled={busy} className="text-teal-700">
              {hasRecipe ? 'Byt recept' : 'Välj recept'}
            </button>
            <button
              type="button"
              onClick={() => {
                setText(entry?.free_text ?? '')
                setEditingText(true)
              }}
              disabled={busy}
              className="text-teal-700"
            >
              {hasText ? 'Ändra text' : 'Skriv fritt'}
            </button>
            {entry && (
              <button type="button" onClick={() => clearEntry.mutate(entry.id)} disabled={busy} className="text-red-700">
                Rensa
              </button>
            )}
          </div>
        )}
        <ErrorText>{(setEntry.error || clearEntry.error) && errorMessage(setEntry.error ?? clearEntry.error)}</ErrorText>
      </Card>
    </li>
  )
}
