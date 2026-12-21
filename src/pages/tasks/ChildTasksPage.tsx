import { format, isSameDay } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import AllowanceMeter from '../../components/AllowanceMeter.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import ParentTaskRow from '../../components/ParentTaskRow.tsx'
import WeekNav from '../../components/WeekNav.tsx'
import { Card, ErrorText } from '../../components/ui.tsx'
import { formatKr, useAllowanceSettings, useAllowanceWeeks, useMarkPaid } from '../../data/allowance.ts'
import { useMembers } from '../../data/members.ts'
import { useWeekInstances } from '../../data/tasks.ts'
import { errorMessage } from '../../lib/errors.ts'
import { dayLabel, fromDateKey, mondayOf, toDateKey, weekDays, weekNumber, weekRangeLabel } from '../../lib/week.ts'

// Route: /uppgifter/barn/:memberId?vecka=<monday> – one child's week for a
// parent (review, mark done on the child's behalf) and the allowance history.
export default function ChildTasksPage() {
  const { memberId } = useParams()
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => new Date())
  const param = params.get('vecka')
  const monday = mondayOf(param ? fromDateKey(param) : today)
  const weekStart = toDateKey(monday)
  const { data: members = [] } = useMembers()
  const { data: instances, isLoading, error } = useWeekInstances(weekStart, memberId)
  const { data: settings } = useAllowanceSettings()
  const child = members.find((m) => m.id === memberId)

  if (!child) return <p className="text-slate-500">{members.length ? 'Barnet finns inte.' : 'Laddar …'}</p>

  const daily = instances?.filter((i) => i.task.recurrence !== 'weekly') ?? []
  const weekly = instances?.filter((i) => i.task.recurrence === 'weekly') ?? []
  const points = instances?.reduce((sum, i) => sum + (i.status === 'approved' ? (i.points_awarded ?? 0) : 0), 0) ?? 0
  const pendingPoints = instances?.reduce((sum, i) => sum + (i.status === 'pending' ? i.task.points : 0), 0) ?? 0

  return (
    <>
      <PageHeader title={child.display_name} backTo="/uppgifter" />
      <WeekNav monday={monday} today={today} onChange={(w) => setParams(w ? { vecka: w } : {})} />

      {isLoading && <p className="text-slate-500">Laddar …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      {instances && (
        <div className="flex flex-col gap-4">
          <Card>
            <AllowanceMeter points={points} pendingPoints={pendingPoints} settings={settings?.get(child.id)} compact />
          </Card>

          {weekDays(monday).map((day) => {
            const key = toDateKey(day)
            const dayItems = daily.filter((i) => i.due_date === key)
            if (dayItems.length === 0) return null
            return (
              <section key={key}>
                <h2 className={`mb-1 text-sm font-semibold first-letter:uppercase ${isSameDay(day, today) ? 'text-teal-700' : 'text-slate-500'}`}>
                  {dayLabel(day)}
                  {isSameDay(day, today) && ' · i dag'}
                </h2>
                <Card className="divide-y divide-slate-100 p-0">
                  {dayItems.map((instance) => (
                    <ParentTaskRow key={instance.id} instance={instance} />
                  ))}
                </Card>
              </section>
            )
          })}

          {weekly.length > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-semibold text-slate-500">Veckans uppdrag · klart senast söndag</h2>
              <Card className="divide-y divide-slate-100 p-0">
                {weekly.map((instance) => (
                  <ParentTaskRow key={instance.id} instance={instance} />
                ))}
              </Card>
            </section>
          )}

          {instances.length === 0 && (
            <Card className="text-slate-500">Inga uppgifter den här veckan.</Card>
          )}

          <AllowanceHistory memberId={child.id} />
        </div>
      )}
    </>
  )
}

function AllowanceHistory({ memberId }: { memberId: string }) {
  const { data: weeks = [] } = useAllowanceWeeks()
  const markPaid = useMarkPaid()
  const childWeeks = weeks.filter((w) => w.member_id === memberId)
  if (childWeeks.length === 0) return null

  return (
    <section>
      <h2 className="mb-1 text-sm font-semibold text-slate-500">Historik</h2>
      <ErrorText>{markPaid.error && errorMessage(markPaid.error)}</ErrorText>
      <Card className="divide-y divide-slate-100 p-0">
        {childWeeks.map((week) => {
          const monday = fromDateKey(week.week_start)
          return (
            <div key={week.week_start} className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block font-medium text-slate-900">
                  Vecka {weekNumber(monday)} <span className="font-normal text-slate-500">({weekRangeLabel(monday)})</span>
                </span>
                <span className="block text-sm text-slate-500">
                  {week.points} av {week.goal} poäng · {week.reached ? 'nådde målet' : 'nådde inte målet'}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-semibold text-slate-900">{formatKr(week.amount)}</span>
                {week.amount > 0 &&
                  (week.paid_at ? (
                    <span className="block text-xs text-teal-700">Utbetald {format(new Date(week.paid_at), 'd MMM', { locale: sv })}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => markPaid.mutate({ memberId, weekStart: week.week_start })}
                      disabled={markPaid.isPending}
                      className="text-xs text-teal-700 underline"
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
