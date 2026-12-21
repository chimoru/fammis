import { addWeeks, isSameDay } from 'date-fns'
import { mondayOf, toDateKey, weekNumber, weekRangeLabel } from '../lib/week.ts'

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
  return (
    <div className="mb-4 flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm">
      <button type="button" onClick={() => onChange(toDateKey(addWeeks(monday, -1)))} className="h-11 w-11 rounded-xl text-2xl text-teal-700" aria-label="Föregående vecka">
        ‹
      </button>
      <div className="text-center">
        <div className="font-semibold text-slate-900">Vecka {weekNumber(monday)}</div>
        <div className="text-sm text-slate-500">{weekRangeLabel(monday)}</div>
        {!isCurrentWeek && (
          <button type="button" onClick={() => onChange(null)} className="text-sm text-teal-700 underline">
            Till denna vecka
          </button>
        )}
      </div>
      <button type="button" onClick={() => onChange(toDateKey(addWeeks(monday, 1)))} className="h-11 w-11 rounded-xl text-2xl text-teal-700" aria-label="Nästa vecka">
        ›
      </button>
    </div>
  )
}
