import { superPartState, type SuperPartState, type SuperWeek } from '../data/superTasks.ts'
import { dayLabel, fromDateKey, weekdayShort } from '../lib/week.ts'
import Icon from './Icon.tsx'
import TaskIcon from './TaskIcon.tsx'

const PART_STYLES: Record<SuperPartState, string> = {
  approved: 'bg-sage text-white',
  pending: 'bg-sun-soft text-sun-ink',
  failed: 'bg-danger-soft text-danger',
  today: 'bg-white ring-2 ring-sage ring-inset',
  later: 'bg-paper',
}
const PART_LABELS: Record<SuperPartState, string> = {
  approved: 'klar',
  pending: 'väntar på granskning',
  failed: 'inte klarad',
  today: 'i dag',
  later: 'kommer',
}

/** A super task's week for a parent: how it is going, one box per day. The days are reviewed in the list below. */
export default function SuperWeekCard({ week, todayKey }: { week: SuperWeek; todayKey: string }) {
  const { task, parts, approved, points, state } = week
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3.5">
        <TaskIcon emoji={task.emoji} />
        <span className="min-w-0 flex-1">
          <span className="block leading-tight font-semibold break-words">{task.title}</span>
          <span className="mt-0.5 block text-[15px] leading-snug text-muted">
            {approved} av {parts.length} dagar klara
          </span>
        </span>
        <span
          className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-[15px] font-bold ${state === 'failed' ? 'bg-danger-soft text-danger' : 'bg-sun-soft text-sun-ink'}`}
        >
          {state === 'done' && <Icon name="star" size={15} filled className="text-sun" />}
          {state === 'failed' ? 'Misslyckad' : state === 'done' ? `+${points}` : `${points} p`}
        </span>
      </div>
      <ul className="flex gap-1.5">
        {parts.map((part) => {
          const partState = superPartState(part, todayKey)
          const day = fromDateKey(part.due_date)
          return (
            <li key={part.id} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[13px] text-muted">
              <span className="first-letter:uppercase" aria-hidden="true">
                {weekdayShort(day)}
              </span>
              <span
                role="img"
                aria-label={`${dayLabel(day)}: ${PART_LABELS[partState]}`}
                className={`flex h-9 w-full items-center justify-center rounded-xl ${PART_STYLES[partState]}`}
              >
                {partState === 'approved' && <Icon name="check" size={18} />}
                {partState === 'pending' && <Icon name="clock" size={18} />}
                {partState === 'failed' && <Icon name="close" size={18} />}
              </span>
            </li>
          )
        })}
      </ul>
      {state === 'failed' && <p className="text-sm text-muted">Blev det fel? Markera dagen som klar i listan nedanför, så är den med igen.</p>}
    </div>
  )
}
