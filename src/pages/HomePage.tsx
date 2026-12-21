import { format, isSameDay } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import AllowanceMeter from '../components/AllowanceMeter.tsx'
import MemberAvatar from '../components/MemberAvatar.tsx'
import { Card, ErrorText } from '../components/ui.tsx'
import { useAllowanceSettings } from '../data/allowance.ts'
import { useMealPlan } from '../data/mealPlan.ts'
import { useMe, useMembers } from '../data/members.ts'
import { useShoppingLists } from '../data/shopping.ts'
import { usePendingInstances, useWeeklyPoints } from '../data/tasks.ts'
import type { MealPlanEntryWithRecipe } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { fromDateKey, mondayOf, toDateKey, weekDays, weekNumber } from '../lib/week.ts'

// Parent start page (PLAN.md 7.1): today's dinner, the week's plan in short,
// tasks waiting for review, the children's points this week and the latest
// shopping list.
export default function HomePage() {
  const { data: me } = useMe()
  const [today] = useState(() => new Date())
  const monday = mondayOf(today)
  const weekStart = toDateKey(monday)

  return (
    <>
      <header className="mb-4">
        <p className="text-sm text-slate-500 first-letter:uppercase">
          {format(today, 'EEEE d MMMM', { locale: sv })} · vecka {weekNumber(monday)}
        </p>
        <h1 className="text-2xl font-bold text-slate-900">Hej {me?.display_name}!</h1>
      </header>
      <div className="flex flex-col gap-4">
        <ReviewCard />
        <DinnerCards weekStart={weekStart} today={today} />
        <PointsCard weekStart={weekStart} />
        <ShoppingCard />
      </div>
    </>
  )
}

function SectionTitle({ children, to, linkText }: { children: ReactNode; to: string; linkText: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between">
      <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">{children}</h2>
      <Link to={to} className="text-sm text-teal-700">
        {linkText} ›
      </Link>
    </div>
  )
}

function ReviewCard() {
  const { data: pending } = usePendingInstances()
  if (!pending || pending.length === 0) return null
  return (
    <Link to="/uppgifter" className="flex items-center gap-3 rounded-2xl bg-amber-50 p-4 shadow-sm ring-1 ring-amber-200">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-lg font-bold text-white">
        {pending.length}
      </span>
      <span className="flex-1 font-medium text-slate-900">
        {pending.length === 1 ? 'uppgift väntar' : 'uppgifter väntar'} på granskning
      </span>
      <span className="text-teal-700">Granska ›</span>
    </Link>
  )
}

function dinnerText(entry: MealPlanEntryWithRecipe | undefined): string | null {
  if (!entry) return null
  return entry.recipe?.title ?? entry.free_text ?? null
}

function DinnerCards({ weekStart, today }: { weekStart: string; today: Date }) {
  const { data: entries, isLoading, error } = useMealPlan(weekStart)
  const todayKey = toDateKey(today)
  const todayEntry = entries?.find((e) => e.date === todayKey)
  const todayText = dinnerText(todayEntry)

  return (
    <>
      <section>
        <SectionTitle to="/veckoplan" linkText="Veckoplan">
          Dagens middag
        </SectionTitle>
        <Card>
          {isLoading && <p className="text-slate-500">Laddar …</p>}
          <ErrorText>{error && errorMessage(error)}</ErrorText>
          {entries &&
            (todayText ? (
              todayEntry?.recipe ? (
                <Link to={`/recept/${todayEntry.recipe.id}`} className="flex items-center justify-between gap-2">
                  <span className="text-lg font-semibold text-slate-900">🍽️ {todayText}</span>
                  {todayEntry.servings && <span className="text-sm text-slate-500">{todayEntry.servings} portioner</span>}
                </Link>
              ) : (
                <p className="text-lg font-semibold text-slate-900">🍽️ {todayText}</p>
              )
            ) : (
              <p className="text-slate-500">
                Ingen middag planerad.{' '}
                <Link to="/veckoplan" className="text-teal-700 underline">
                  Planera veckan
                </Link>
              </p>
            ))}
        </Card>
      </section>

      {entries && (
        <section>
          <SectionTitle to="/veckoplan" linkText="Ändra">
            Veckans middagar
          </SectionTitle>
          <Card className="divide-y divide-slate-100 p-0">
            {weekDays(fromDateKey(weekStart)).map((day) => {
              const key = toDateKey(day)
              const text = dinnerText(entries.find((e) => e.date === key))
              const isToday = isSameDay(day, today)
              return (
                <div key={key} className={`flex gap-3 px-4 py-2 ${isToday ? 'bg-teal-50' : ''}`}>
                  <span className={`w-10 shrink-0 text-sm ${isToday ? 'font-semibold text-teal-700' : 'text-slate-500'}`}>
                    {format(day, 'EEE', { locale: sv }).slice(0, 3)}
                  </span>
                  <span className={`truncate text-sm ${text ? 'text-slate-900' : 'text-slate-400'}`}>{text ?? '–'}</span>
                </div>
              )
            })}
          </Card>
        </section>
      )}
    </>
  )
}

function PointsCard({ weekStart }: { weekStart: string }) {
  const { data: members = [] } = useMembers()
  const { data: points = [] } = useWeeklyPoints(weekStart)
  const { data: pending = [] } = usePendingInstances()
  const { data: settings } = useAllowanceSettings()
  const children = members.filter((m) => m.role === 'child')
  if (children.length === 0) return null

  return (
    <section>
      <SectionTitle to="/uppgifter" linkText="Uppgifter">
        Barnens poäng
      </SectionTitle>
      <Card className="flex flex-col gap-4">
        {children.map((child) => {
          const childPoints = points.find((p) => p.member_id === child.id && p.week_start === weekStart)?.points ?? 0
          const pendingPoints = pending
            .filter((i) => i.member_id === child.id && toDateKey(mondayOf(fromDateKey(i.due_date))) === weekStart)
            .reduce((sum, i) => sum + i.task.points, 0)
          return (
            <Link key={child.id} to={`/uppgifter/barn/${child.id}`} className="flex items-center gap-3">
              <MemberAvatar member={child} />
              <div className="min-w-0 flex-1">
                <p className="mb-1 font-medium text-slate-900">{child.display_name}</p>
                <AllowanceMeter points={childPoints} pendingPoints={pendingPoints} settings={settings?.get(child.id)} compact />
              </div>
            </Link>
          )
        })}
      </Card>
    </section>
  )
}

function ShoppingCard() {
  const { data: lists } = useShoppingLists()
  const latest = lists?.[0]
  if (!latest) return null
  const total = latest.shopping_list_items.length
  const done = latest.shopping_list_items.filter((i) => i.checked).length

  return (
    <section>
      <SectionTitle to="/inkop" linkText="Alla listor">
        Senaste inköpslistan
      </SectionTitle>
      <Link to={`/inkop/${latest.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
        <span className="text-2xl" aria-hidden>
          🛒
        </span>
        <span className="flex-1">
          <span className="block font-medium text-slate-900">{latest.title}</span>
          <span className="block text-sm text-slate-500">
            {total === 0 ? 'Tom lista' : done === total ? 'Allt avbockat ✓' : `${total - done} kvar att handla`}
          </span>
        </span>
        <span className="text-sm text-slate-600">
          {done}/{total}
        </span>
      </Link>
    </section>
  )
}
