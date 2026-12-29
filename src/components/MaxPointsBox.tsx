import type { ReactNode } from 'react'
import type { MaxPoints } from '../data/maxPoints.ts'
import { fromDateKey, mondayOf, toDateKey, weekNumber } from '../lib/week.ts'

/** The most points a child can get in a week, with a line for each week that differs. */
export default function MaxPointsBox({
  label,
  max,
  today,
  children,
  className = '',
}: {
  label: string
  max: MaxPoints
  today: Date
  children?: ReactNode
  className?: string
}) {
  const thisWeek = toDateKey(mondayOf(today))
  return (
    <div className={`bg-sage-soft px-4 py-2.5 text-sage-dark ${className}`}>
      <p className="flex items-baseline justify-between gap-3 font-semibold">
        {label}
        <span className="shrink-0 text-lg font-bold">{max.everyWeek} p</span>
      </p>
      {max.otherWeeks.map((week) => (
        <p key={week.weekStart} className="flex justify-between gap-3 text-sm">
          {week.weekStart === thisWeek ? 'Den här veckan' : `Vecka ${weekNumber(fromDateKey(week.weekStart))}`}
          <span className="shrink-0 font-semibold">{week.points} p</span>
        </p>
      ))}
      {children}
    </div>
  )
}
