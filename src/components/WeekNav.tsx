import { addWeeks, isSameDay } from 'date-fns'
import { mondayOf, toDateKey, weekNumber, weekRangeLabel } from '../lib/week.ts'
import Icon from './Icon.tsx'

// "‹ Vecka 52 · 21–27 dec ›" with a link back to the current week.
export default function WeekNav({
  monday,
  today,
  onChange,
}: {
  monday: Date
  today: Date
  onChange: (weekStart: string | null) => void
}) {
  const isCurrentWeek = isSameDay(monday, mondayOf(today))
  const arrow = 'flex h-11 w-11 items-center justify-center rounded-2xl bg-paper text-ink'
  return (
    <div className="mb-4 flex items-center justify-between rounded-3xl bg-white p-2 shadow-card">
      <button type="button" onClick={() => onChange(toDateKey(addWeeks(monday, -1)))} className={arrow} aria-label="Föregående vecka">
        <Icon name="chevronLeft" />
      </button>
      <div className="text-center">
        <div className="text-[17px] leading-tight font-bold text-ink">Vecka {weekNumber(monday)}</div>
        <div className="text-sm text-muted">{weekRangeLabel(monday)}</div>
        {!isCurrentWeek && (
          <button type="button" onClick={() => onChange(null)} className="min-h-8 px-2 text-sm font-semibold text-sage">
            Till denna vecka
          </button>
        )}
      </div>
      <button type="button" onClick={() => onChange(toDateKey(addWeeks(monday, 1)))} className={arrow} aria-label="Nästa vecka">
        <Icon name="chevronRight" />
      </button>
    </div>
  )
}
