import { addDays, addWeeks } from 'date-fns'
import { useState } from 'react'
import { Link } from 'react-router'
import AllowanceMeter from '../../components/AllowanceMeter.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import ParentTaskRow from '../../components/ParentTaskRow.tsx'
import { Card, ErrorText } from '../../components/ui.tsx'
import { formatKr, useAllowanceSettings, useAllowanceWeeks, useCloseWeek, useMarkPaid } from '../../data/allowance.ts'
import { useMembers } from '../../data/members.ts'
import { usePendingInstances, useWeeklyPoints } from '../../data/tasks.ts'
import type { AllowanceSettings, Member, TaskInstanceWithTask } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { fromDateKey, mondayOf, toDateKey, weekNumber, weekRangeLabel } from '../../lib/week.ts'

const RESULT_WEEKS_BACK = 8

// Uppgifter (parents): review list, last weeks' results to close and pay,
// and this week's points per child.
export default function TasksOverviewPage() {
  const [today] = useState(() => new Date())
  const thisMonday = toDateKey(mondayOf(today))
  const fromWeek = toDateKey(addWeeks(mondayOf(today), -RESULT_WEEKS_BACK))
  const { data: members = [] } = useMembers()
  const { data: pending = [], error: pendingError, isLoading: pendingLoading } = usePendingInstances()
  const { data: points = [] } = useWeeklyPoints(fromWeek)
  const { data: settings } = useAllowanceSettings()
  const children = members.filter((m) => m.role === 'child')

  const pointsFor = (memberId: string, weekStart: string) =>
    points.find((p) => p.member_id === memberId && p.week_start === weekStart)?.points ?? 0
  const pendingPointsFor = (memberId: string, weekStart: string) =>
    pending
      .filter((i) => i.member_id === memberId && toDateKey(mondayOf(fromDateKey(i.due_date))) === weekStart)
      .reduce((sum, i) => sum + i.task.points, 0)

  return (
    <>
      <PageHeader title="Uppgifter">
        <Link to="/uppgifter/hantera" className="rounded-xl px-3 py-2 text-sm text-teal-700 ring-1 ring-teal-700">
          Hantera
        </Link>
      </PageHeader>

      <div className="flex flex-col gap-5">
        <section>
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Att granska {pending.length > 0 && `(${pending.length})`}
          </h2>
          <ErrorText>{pendingError && errorMessage(pendingError)}</ErrorText>
          <Card className="divide-y divide-slate-100 p-0">
            {pendingLoading && <p className="px-4 py-3 text-slate-500">Laddar …</p>}
            {!pendingLoading && pending.length === 0 && (
              <p className="px-4 py-3 text-slate-500">Inget att granska just nu. 👍</p>
            )}
            {pending.map((instance) => (
              <ParentTaskRow
                key={instance.id}
                instance={instance}
                child={members.find((m) => m.id === instance.member_id)}
                showDate
              />
            ))}
          </Card>
        </section>

        <WeekResults
          kids={children}
          settings={settings}
          thisMonday={thisMonday}
          fromWeek={fromWeek}
          pointsFor={pointsFor}
          weeksWithPoints={points}
          pending={pending}
        />

        <section>
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Vecka {weekNumber(fromDateKey(thisMonday))}
          </h2>
          {children.length === 0 && (
            <Card className="text-slate-600">
              Lägg till barnen under{' '}
              <Link to="/installningar/familj" className="text-teal-700 underline">
                Inställningar → Familj
              </Link>
              .
            </Card>
          )}
          <div className="flex flex-col gap-2">
            {children.map((child) => (
              <Link key={child.id} to={`/uppgifter/barn/${child.id}`} className="block rounded-2xl bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center gap-3">
                  <MemberAvatar member={child} />
                  <span className="flex-1 font-medium text-slate-900">{child.display_name}</span>
                  <span className="text-sm text-teal-700">Veckan ›</span>
                </div>
                <AllowanceMeter
                  points={pointsFor(child.id, thisMonday)}
                  pendingPoints={pendingPointsFor(child.id, thisMonday)}
                  settings={settings?.get(child.id)}
                  compact
                />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}

// "Veckans resultat": ended weeks with points that are not closed yet, and
// closed weeks with money left to pay out.
function WeekResults({
  kids,
  settings,
  thisMonday,
  fromWeek,
  pointsFor,
  weeksWithPoints,
  pending,
}: {
  kids: Member[]
  settings: Map<string, AllowanceSettings> | undefined
  thisMonday: string
  fromWeek: string
  pointsFor: (memberId: string, weekStart: string) => number
  weeksWithPoints: { member_id: string; week_start: string; points: number }[]
  pending: TaskInstanceWithTask[]
}) {
  const { data: closedWeeks = [] } = useAllowanceWeeks()
  const closeWeek = useCloseWeek()
  const markPaid = useMarkPaid()

  const items = kids.flatMap((child) => {
    const childSettings = settings?.get(child.id)
    const closed = closedWeeks.filter((w) => w.member_id === child.id)
    const closedKeys = new Set(closed.map((w) => w.week_start))
    const toClose = childSettings?.active
      ? weeksWithPoints
          .filter(
            (p) =>
              p.member_id === child.id &&
              p.week_start < thisMonday &&
              p.week_start >= fromWeek &&
              p.points > 0 &&
              !closedKeys.has(p.week_start),
          )
          .map((p) => p.week_start)
          .sort()
          .reverse()
      : []
    const toPay = closed.filter((w) => !w.paid_at && w.amount > 0)
    return [
      ...toClose.map((weekStart) => ({ kind: 'close' as const, child, weekStart, settings: childSettings! })),
      ...toPay.map((week) => ({ kind: 'pay' as const, child, weekStart: week.week_start, week })),
    ]
  })

  if (items.length === 0) return null

  function handleClose(child: Member, weekStart: string) {
    const waiting = pending.filter(
      (i) => i.member_id === child.id && i.due_date >= weekStart && i.due_date <= toDateKey(addDays(fromDateKey(weekStart), 6)),
    ).length
    const warning = waiting
      ? `${waiting} ${waiting === 1 ? 'uppgift' : 'uppgifter'} från veckan väntar fortfarande på granskning och räknas inte om du stänger nu.\n\n`
      : ''
    if (!window.confirm(`${warning}Stänga vecka ${weekNumber(fromDateKey(weekStart))} för ${child.display_name}? Resultatet låses.`)) return
    closeWeek.mutate({ memberId: child.id, weekStart })
  }

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">Veckans resultat</h2>
      <ErrorText>{(closeWeek.error || markPaid.error) && errorMessage(closeWeek.error ?? markPaid.error)}</ErrorText>
      <div className="flex flex-col gap-2">
        {items.map((item) => {
          const monday = fromDateKey(item.weekStart)
          const label = `Vecka ${weekNumber(monday)} (${weekRangeLabel(monday)})`
          if (item.kind === 'close') {
            const points = pointsFor(item.child.id, item.weekStart)
            const reached = points >= item.settings.points_goal
            const waiting = pending.some((i) => i.member_id === item.child.id && toDateKey(mondayOf(fromDateKey(i.due_date))) === item.weekStart)
            return (
              <Card key={`close-${item.child.id}-${item.weekStart}`} className="flex flex-col gap-2 border-l-4 border-amber-400">
                <div className="flex items-center gap-3">
                  <MemberAvatar member={item.child} />
                  <span className="flex-1">
                    <span className="block font-medium text-slate-900">{item.child.display_name}</span>
                    <span className="block text-sm text-slate-500">{label}</span>
                  </span>
                </div>
                <p className="text-slate-800">
                  {points} av {item.settings.points_goal} poäng ·{' '}
                  <strong>{reached ? `Nådde målet: ${formatKr(item.settings.weekly_amount)}` : 'Nådde inte målet: 0 kr'}</strong>
                </p>
                {waiting && <p className="text-sm text-amber-800">⚠️ Det finns uppgifter från veckan som väntar på granskning.</p>}
                <button
                  type="button"
                  onClick={() => handleClose(item.child, item.weekStart)}
                  disabled={closeWeek.isPending}
                  className="min-h-11 rounded-xl bg-teal-700 font-medium text-white disabled:opacity-50"
                >
                  Stäng veckan
                </button>
              </Card>
            )
          }
          return (
            <Card key={`pay-${item.child.id}-${item.weekStart}`} className="flex flex-col gap-2 border-l-4 border-teal-600">
              <div className="flex items-center gap-3">
                <MemberAvatar member={item.child} />
                <span className="flex-1">
                  <span className="block font-medium text-slate-900">{item.child.display_name}</span>
                  <span className="block text-sm text-slate-500">{label} · stängd</span>
                </span>
                <span className="font-semibold text-slate-900">{formatKr(item.week.amount)}</span>
              </div>
              <button
                type="button"
                onClick={() => markPaid.mutate({ memberId: item.child.id, weekStart: item.weekStart })}
                disabled={markPaid.isPending}
                className="min-h-11 rounded-xl bg-white font-medium text-teal-800 ring-1 ring-teal-700 disabled:opacity-50"
              >
                Markera som utbetald
              </button>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
