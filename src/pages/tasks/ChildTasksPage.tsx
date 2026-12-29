import { format, isSameDay } from 'date-fns'
import { sv } from 'date-fns/locale'
import { Fragment } from 'react'
import { useParams, useSearchParams } from 'react-router'
import AllowanceMeter from '../../components/AllowanceMeter.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import ParentTaskRow from '../../components/ParentTaskRow.tsx'
import { Bone, Handoff, RowsSkeleton, TextBone } from '../../components/Skeleton.tsx'
import SuperWeekCard from '../../components/SuperWeekCard.tsx'
import WeekNav from '../../components/WeekNav.tsx'
import { Card, ErrorText, ListHeading, SectionTitle } from '../../components/ui.tsx'
import { formatKr, useAllowanceSettings, useAllowanceWeeks, useMarkPaid } from '../../data/allowance.ts'
import { byDayPart } from '../../data/dayParts.ts'
import { useMembers } from '../../data/members.ts'
import { superWeeks } from '../../data/superTasks.ts'
import { pendingPoints, useWeekInstances } from '../../data/tasks.ts'
import { errorMessage } from '../../lib/errors.ts'
import { useToday } from '../../lib/useToday.ts'
import { dayLabel, fromDateKey, mondayOf, toDateKey, weekDays, weekNumber, weekRangeLabel } from '../../lib/week.ts'

// Route: /uppgifter/barn/:memberId?vecka=<monday> – one child's week for a
// parent (review, mark done on the child's behalf) and the allowance history.
export default function ChildTasksPage() {
  const { memberId } = useParams()
  const [params, setParams] = useSearchParams()
  const today = useToday()
  const param = params.get('vecka')
  const monday = mondayOf(param ? fromDateKey(param) : today)
  const weekStart = toDateKey(monday)
  const { data: members = [], isLoading: membersLoading } = useMembers()
  const { data: instances, isLoading, error } = useWeekInstances(weekStart, memberId)
  const { data: settings, isLoading: settingsLoading } = useAllowanceSettings()
  // Read by AllowanceHistory; waiting for it here keeps the page from jumping.
  const { isLoading: historyLoading } = useAllowanceWeeks()
  const child = members.find((m) => m.id === memberId)

  if (!child && !membersLoading) return <p className="text-muted">Barnet finns inte.</p>

  const todayKey = toDateKey(today)
  const supers = superWeeks(instances ?? [], todayKey)
  const daily = instances?.filter((i) => i.task.recurrence !== 'weekly') ?? []
  const weekly = instances?.filter((i) => i.task.recurrence === 'weekly') ?? []
  const points = instances?.reduce((sum, i) => sum + (i.status === 'approved' ? (i.points_awarded ?? 0) : 0), 0) ?? 0

  return (
    <>
      <PageHeader
        title={child?.display_name ?? <TextBone className="w-32" />}
        backTo="/uppgifter"
        pinned={<WeekNav monday={monday} today={today} onChange={(w) => setParams(w ? { vecka: w } : {})} />}
      />

      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <Handoff loading={isLoading || membersLoading || settingsLoading || historyLoading} skeleton={<ChildWeekSkeleton />}>
        {instances && child && (
          <div className="flex flex-col gap-3">
            <Card>
              <AllowanceMeter points={points} pendingPoints={pendingPoints(instances)} settings={settings?.get(child.id)} />
            </Card>

            {supers.length > 0 && (
              <section>
                <SectionTitle>{supers.length === 1 ? 'Superuppgift' : 'Superuppgifter'}</SectionTitle>
                <Card className="divide-y divide-line">
                  {supers.map((week) => (
                    <SuperWeekCard key={week.task.id} week={week} todayKey={todayKey} />
                  ))}
                </Card>
              </section>
            )}

            {weekDays(monday).map((day) => {
              const key = toDateKey(day)
              const dayItems = daily.filter((i) => i.due_date === key)
              if (dayItems.length === 0) return null
              return (
                <section key={key}>
                  <h2 className={`mb-1.5 font-bold first-letter:uppercase ${isSameDay(day, today) ? 'text-sage' : 'text-ink'}`}>
                    {isSameDay(day, today) ? `I dag, ${dayLabel(day)}` : dayLabel(day)}
                  </h2>
                  <Card className="divide-y divide-line overflow-hidden">
                    {byDayPart(dayItems, (i) => i.task.day_part).map((part) => (
                      <Fragment key={part.key}>
                        <ListHeading>{part.label}</ListHeading>
                        {part.items.map((instance) => (
                          <ParentTaskRow key={instance.id} instance={instance} />
                        ))}
                      </Fragment>
                    ))}
                  </Card>
                </section>
              )
            })}

            {weekly.length > 0 && (
              <section>
                <SectionTitle>Veckans uppdrag, klart senast söndag</SectionTitle>
                <Card className="divide-y divide-line">
                  {weekly.map((instance) => (
                    <ParentTaskRow key={instance.id} instance={instance} />
                  ))}
                </Card>
              </section>
            )}

            {instances.length === 0 && (
              <Card className="text-muted p-4">Inga uppgifter den här veckan.</Card>
            )}

            <AllowanceHistory memberId={child.id} />
          </div>
        )}
      </Handoff>
    </>
  )
}

function ChildWeekSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-1.5 p-4 text-sm">
        <Bone className="h-2.5 rounded-full" />
        <span>
          <TextBone className="w-32" />
        </span>
      </Card>
      {[1, 2, 3].map((i) => (
        <section key={i}>
          <p className="mb-1.5">
            <TextBone className="w-36" />
          </p>
          <RowsSkeleton rows={2} lead="h-9 w-9" rowClass="gap-3.5 p-4" />
        </section>
      ))}
    </div>
  )
}

function AllowanceHistory({ memberId }: { memberId: string }) {
  const { data: weeks = [] } = useAllowanceWeeks()
  const markPaid = useMarkPaid()
  const childWeeks = weeks.filter((w) => w.member_id === memberId)
  if (childWeeks.length === 0) return null

  return (
    <section>
      <SectionTitle>Historik</SectionTitle>
      <ErrorText>{markPaid.error && errorMessage(markPaid.error)}</ErrorText>
      <Card className="divide-y divide-line">
        {childWeeks.map((week) => {
          const monday = fromDateKey(week.week_start)
          return (
            <div key={week.week_start} className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block font-semibold text-ink">
                  Vecka {weekNumber(monday)} <span className="font-normal text-muted">({weekRangeLabel(monday)})</span>
                </span>
                <span className="block text-sm text-muted">
                  {week.points} av {week.goal} poäng, {week.reached ? 'nådde målet' : 'nådde inte målet'}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-semibold text-ink">{formatKr(week.amount)}</span>
                {week.amount > 0 &&
                  (week.paid_at ? (
                    <span className="block text-sm text-sage">Utbetald {format(new Date(week.paid_at), 'd MMM', { locale: sv })}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => markPaid.mutate({ memberId, weekStart: week.week_start })}
                      disabled={markPaid.isPending}
                      className="min-h-11 text-sm font-semibold text-sage"
                    >
                      Markera som utbetald
                    </button>
                  ))}
              </span>
            </div>
          )
        })}
      </Card>
    </section>
  )
}
