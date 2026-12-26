import { addDays, addWeeks } from 'date-fns'
import { Link } from 'react-router'
import AllowanceMeter from '../../components/AllowanceMeter.tsx'
import Icon from '../../components/Icon.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import ParentTaskRow from '../../components/ParentTaskRow.tsx'
import { Bone, Handoff, RowsSkeleton, TextBone } from '../../components/Skeleton.tsx'
import { Button, Card, ErrorText, SectionTitle } from '../../components/ui.tsx'
import { formatKr, useAllowanceSettings, useAllowanceWeeks, useCloseWeek, useMarkPaid } from '../../data/allowance.ts'
import { useMembers } from '../../data/members.ts'
import { usePendingInstances, useWeeklyPoints } from '../../data/tasks.ts'
import type { AllowanceSettings, Member, TaskInstanceWithTask } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { useToday } from '../../lib/useToday.ts'
import { fromDateKey, mondayOf, toDateKey, weekNumber } from '../../lib/week.ts'

const RESULT_WEEKS_BACK = 8

// Uppgifter (parents): review list, last weeks' results to close and pay,
// and this week's points per child.
export default function TasksOverviewPage() {
  const today = useToday()
  const thisMonday = toDateKey(mondayOf(today))
  const fromWeek = toDateKey(addWeeks(mondayOf(today), -RESULT_WEEKS_BACK))
  const { data: members = [], isLoading: membersLoading } = useMembers()
  const { data: pending = [], error: pendingError, isLoading: pendingLoading } = usePendingInstances()
  const { data: points = [], isLoading: pointsLoading } = useWeeklyPoints(fromWeek)
  const { data: settings, isLoading: settingsLoading } = useAllowanceSettings()
  // Read by WeekResults; waiting for it here keeps the page from jumping.
  const { isLoading: closedLoading } = useAllowanceWeeks()
  const loading = membersLoading || pendingLoading || pointsLoading || settingsLoading || closedLoading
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
        <Link to="/uppgifter/hantera" className="flex min-h-11 items-center rounded-2xl bg-white px-4 font-semibold text-ink shadow-card">
          Hantera
        </Link>
      </PageHeader>

      <Handoff loading={loading} skeleton={<OverviewSkeleton />}>
        <div className="flex flex-col gap-3">
          <section>
            <SectionTitle>
              Att granska {pending.length > 0 && `(${pending.length})`}
            </SectionTitle>
            <ErrorText>{pendingError && errorMessage(pendingError)}</ErrorText>
            <Card className="divide-y divide-line">
              {pending.length === 0 && (
                <p className="px-4 py-3 text-muted">Inget att granska just nu.</p>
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
            <SectionTitle>
              Vecka {weekNumber(fromDateKey(thisMonday))}
            </SectionTitle>
            {children.length === 0 && (
              <Card className="text-muted p-4">
                Lägg till barnen under{' '}
                <Link to="/installningar/familj" className="font-semibold text-sage">
                  Inställningar → Familj
                </Link>
                .
              </Card>
            )}
            <div className="flex flex-col gap-2">
              {children.map((child) => (
                <Link key={child.id} to={`/uppgifter/barn/${child.id}`} className="block rounded-2xl bg-white p-4 shadow-card">
                  <div className="mb-3 flex items-center gap-3">
                    <MemberAvatar member={child} />
                    <span className="flex-1 text-[17px] font-semibold text-ink">{child.display_name}</span>
                    <Icon name="chevronRight" size={20} className="text-muted" />
                  </div>
                  <AllowanceMeter
                    points={pointsFor(child.id, thisMonday)}
                    pendingPoints={pendingPointsFor(child.id, thisMonday)}
                    settings={settings?.get(child.id)}
                  />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </Handoff>
    </>
  )
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <section>
        <SectionTitle>Att granska</SectionTitle>
        <RowsSkeleton rows={1} twoLines={false} />
      </section>
      <section>
        <SectionTitle>
          <TextBone className="w-24" />
        </SectionTitle>
        <div className="flex flex-col gap-2">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-2xl bg-white p-4 shadow-card">
              <div className="mb-3 flex items-center gap-3">
                <Bone className="h-11 w-11 rounded-full" />
                <TextBone className="w-28" />
              </div>
              <Bone className="mb-1.5 h-2.5 rounded-full" />
              <p className="text-sm">
                <TextBone className="w-32" />
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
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
      <SectionTitle>Veckans resultat</SectionTitle>
      <ErrorText>{(closeWeek.error || markPaid.error) && errorMessage(closeWeek.error ?? markPaid.error)}</ErrorText>
      <div className="flex flex-col gap-2">
        {items.map((item) => {
          const monday = fromDateKey(item.weekStart)
          const label = `Vecka ${weekNumber(monday)}`
          if (item.kind === 'close') {
            const points = pointsFor(item.child.id, item.weekStart)
            const reached = points >= item.settings.points_goal
            const waiting = pending.some((i) => i.member_id === item.child.id && toDateKey(mondayOf(fromDateKey(i.due_date))) === item.weekStart)
            return (
              <Card key={`close-${item.child.id}-${item.weekStart}`} className="flex flex-col gap-3 p-4">
                <div className="flex items-center gap-3.5">
                  <MemberAvatar member={item.child} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {item.child.display_name} {reached ? 'nådde målet!' : 'nådde inte målet'}
                    </span>
                    <span className="block text-[15px] text-muted">
                      {label}, {points} av {item.settings.points_goal} poäng
                    </span>
                  </span>
                  <AmountBadge amount={reached ? item.settings.weekly_amount : 0} />
                </div>
                {waiting && <p className="text-sm text-sun-ink">Det finns uppgifter från veckan som väntar på granskning.</p>}
                <Button type="button" variant="soft" onClick={() => handleClose(item.child, item.weekStart)} disabled={closeWeek.isPending}>
                  Stäng veckan
                </Button>
              </Card>
            )
          }
          return (
            <Card key={`pay-${item.child.id}-${item.weekStart}`} className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-3.5">
                <MemberAvatar member={item.child} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{item.child.display_name} ska få veckopeng</span>
                  <span className="block text-[15px] text-muted">{label}, stängd</span>
                </span>
                <AmountBadge amount={item.week.amount} />
              </div>
              <Button
                type="button"
                variant="soft"
                onClick={() => markPaid.mutate({ memberId: item.child.id, weekStart: item.weekStart })}
                disabled={markPaid.isPending}
              >
                Markera som utbetald
              </Button>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

function AmountBadge({ amount }: { amount: number }) {
  return (
    <span className={`shrink-0 rounded-xl px-3 py-1.5 font-bold ${amount > 0 ? 'bg-sun-soft text-sun-ink' : 'bg-sand text-muted'}`}>
      {formatKr(amount)}
    </span>
  )
}
