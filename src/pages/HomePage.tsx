import { format, isSameDay } from 'date-fns'
import { sv } from 'date-fns/locale'
import { Link } from 'react-router'
import AllowanceMeter from '../components/AllowanceMeter.tsx'
import HomeSkeleton from '../components/HomeSkeleton.tsx'
import Icon from '../components/Icon.tsx'
import MemberAvatar from '../components/MemberAvatar.tsx'
import PageHeader from '../components/PageHeader.tsx'
import RecipeImage from '../components/RecipeImage.tsx'
import { Handoff } from '../components/Skeleton.tsx'
import { Card, ErrorText, IconTile, SectionTitle } from '../components/ui.tsx'
import { useAllowanceSettings } from '../data/allowance.ts'
import { useMealPlan } from '../data/mealPlan.ts'
import { useMe, useMembers } from '../data/members.ts'
import { useRecipeImageUrls } from '../data/recipes.ts'
import { useShoppingLists } from '../data/shopping.ts'
import { usePendingInstances, useWeeklyPoints } from '../data/tasks.ts'
import type { MealPlanEntryWithRecipe } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { useToday } from '../lib/useToday.ts'
import { fromDateKey, mondayOf, toDateKey, weekDays, weekdayShort, weekNumber } from '../lib/week.ts'

// Parent start page (PLAN.md 7.1): today's dinner, the week's plan in short,
// tasks waiting for review, the children's points this week and the latest
// shopping list. The profile picture opens Settings.
export default function HomePage() {
  const { data: me } = useMe()
  const today = useToday()
  const monday = mondayOf(today)
  const weekStart = toDateKey(monday)
  // The cards below use the same queries. Waiting for all of them keeps the page from jumping.
  const loading = [
    useMealPlan(weekStart),
    useMembers(),
    usePendingInstances(),
    useWeeklyPoints(weekStart),
    useAllowanceSettings(),
    useShoppingLists(),
  ].some((query) => query.isLoading)

  return (
    <>
      <PageHeader
        title={`Hej ${me?.display_name}!`}
        subtitle={`${format(today, 'EEEE d MMMM', { locale: sv })}, vecka ${weekNumber(monday)}`}
      >
        {me && (
          <Link to="/installningar" aria-label="Inställningar" className="shrink-0 rounded-full">
            <MemberAvatar member={me} size={48} />
          </Link>
        )}
      </PageHeader>
      <Handoff loading={loading} skeleton={<HomeSkeleton />}>
        <div className="flex flex-col gap-3">
          <ReviewCard />
          <DinnerCards weekStart={weekStart} today={today} />
          <PointsCard weekStart={weekStart} />
          <ShoppingCard />
        </div>
      </Handoff>
    </>
  )
}

function ReviewCard() {
  const { data: pending } = usePendingInstances()
  const { data: members = [] } = useMembers()
  if (!pending || pending.length === 0) return null
  const waiting = members.filter((m) => pending.some((i) => i.member_id === m.id))
  return (
    <Link to="/uppgifter" className="flex items-center gap-3 rounded-3xl bg-sun-soft p-3.5 text-ink">
      <span className="flex shrink-0 -space-x-3.5">
        {waiting.slice(0, 3).map((member) => (
          <span key={member.id} className="rounded-full border-3 border-sun-soft">
            <MemberAvatar member={member} size={40} />
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <strong className="block font-bold">
          {pending.length} {pending.length === 1 ? 'uppgift' : 'uppgifter'}
        </strong>
        <span className="text-[15px] text-sun-ink">att granska</span>
      </span>
      <span className="flex min-h-11 items-center rounded-xl bg-ink px-4 text-[15px] font-semibold text-white">Granska</span>
    </Link>
  )
}

function dinnerText(entry: MealPlanEntryWithRecipe | undefined): string | null {
  if (!entry) return null
  return entry.recipe?.title ?? entry.free_text ?? null
}

function DinnerCards({ weekStart, today }: { weekStart: string; today: Date }) {
  const { data: entries, error } = useMealPlan(weekStart)
  const todayKey = toDateKey(today)
  const todayEntry = entries?.find((e) => e.date === todayKey)
  const todayText = dinnerText(todayEntry)
  const recipe = todayEntry?.recipe
  const { data: imageUrls, isFetching: imagesLoading } = useRecipeImageUrls([recipe?.image_path ?? null])
  const imageUrl = recipe?.image_path ? imageUrls?.get(recipe.image_path) : undefined

  return (
    <>
      <section>
        <SectionTitle>Dagens middag</SectionTitle>
        <ErrorText>{error && errorMessage(error)}</ErrorText>
        {entries &&
          (recipe ? (
            <Link to={`/recept/${recipe.id}`} className="block overflow-hidden rounded-3xl bg-white shadow-card">
              {recipe.image_path && <RecipeImage url={imageUrl} pending={imagesLoading} title={recipe.title} shape="h-48 sm:h-72" />}
              <span className="block px-4.5 pt-3.5 pb-4">
                <span className="block text-xl font-bold tracking-tight">{recipe.title}</span>
                <span className="mt-1 flex flex-wrap gap-x-4 text-[15px] text-muted">
                  {recipe.time_minutes && (
                    <span className="flex items-center gap-1.5">
                      <Icon name="clock" size={17} />
                      {recipe.time_minutes} min
                    </span>
                  )}
                  {todayEntry?.servings && (
                    <span className="flex items-center gap-1.5">
                      <Icon name="users" size={17} />
                      {todayEntry.servings} portioner
                    </span>
                  )}
                </span>
              </span>
            </Link>
          ) : todayText ? (
            <Card className="px-4.5 py-4">
              <p className="text-xl font-bold tracking-tight">{todayText}</p>
            </Card>
          ) : (
            <Card className="flex items-center justify-between gap-3 py-3 pr-3 pl-4.5">
              <p className="text-muted">Ingen middag planerad</p>
              <Link to="/veckoplan" className="flex min-h-11 shrink-0 items-center rounded-xl bg-sage-soft px-4 text-[15px] font-semibold text-sage">
                Planera
              </Link>
            </Card>
          ))}
      </section>

      {entries && (
        <section>
          <SectionTitle to="/veckoplan" linkText="Ändra">
            Veckans middagar
          </SectionTitle>
          <Card className="p-2">
            {weekDays(fromDateKey(weekStart)).map((day) => {
              const key = toDateKey(day)
              const text = dinnerText(entries.find((e) => e.date === key))
              const isToday = isSameDay(day, today)
              return (
                <div key={key} className={`flex gap-3 rounded-xl px-2.5 py-1.5 ${isToday ? 'bg-sage-soft' : ''}`}>
                  <span className={`w-14 shrink-0 text-[15px] leading-6 ${isToday ? 'font-bold text-sage' : 'font-medium text-muted'}`}>
                    {weekdayShort(day)} {format(day, 'd')}
                  </span>
                  <span className={`truncate ${isToday ? 'font-semibold' : 'font-medium'} ${text ? 'text-ink' : 'text-muted'}`}>
                    {text ?? 'Inget planerat'}
                  </span>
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
      <Card className="divide-y divide-line">
        {children.map((child) => {
          const childPoints = points.find((p) => p.member_id === child.id && p.week_start === weekStart)?.points ?? 0
          const pendingPoints = pending
            .filter((i) => i.member_id === child.id && toDateKey(mondayOf(fromDateKey(i.due_date))) === weekStart)
            .reduce((sum, i) => sum + i.task.points, 0)
          return (
            <Link key={child.id} to={`/uppgifter/barn/${child.id}`} className="flex items-center gap-3.5 p-4">
              <MemberAvatar member={child} size={48} />
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 font-semibold text-ink">{child.display_name}</p>
                <AllowanceMeter points={childPoints} pendingPoints={pendingPoints} settings={settings?.get(child.id)} />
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
      <Link to={`/inkop/${latest.id}`} className="flex items-center gap-3.5 rounded-3xl bg-white p-4 shadow-card">
        <IconTile name="cart" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{latest.title}</span>
          <span className="block text-[15px] text-muted">
            {total === 0 ? 'Tom lista' : done === total ? 'Allt avbockat' : `${total - done} kvar att handla`}
          </span>
        </span>
        <span className="text-[15px] text-muted">
          {done}/{total}
        </span>
      </Link>
    </section>
  )
}
