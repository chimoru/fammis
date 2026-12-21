import { formatKr } from '../data/allowance.ts'
import type { AllowanceSettings } from '../data/types.ts'

// The week's progress: approved points (solid) and points waiting for review
// ("på väg in", lighter, not counted yet). Without an active allowance it only
// shows the week's points. Kept simple so it is easy to restyle later.
export default function AllowanceMeter({
  points,
  pendingPoints,
  settings,
  compact,
}: {
  points: number
  pendingPoints: number
  settings: AllowanceSettings | undefined
  compact?: boolean
}) {
  const pendingText = pendingPoints > 0 ? ` (+${pendingPoints} på väg in)` : ''

  if (!settings?.active) {
    return (
      <p className={compact ? 'text-slate-700' : 'text-center text-2xl font-bold text-slate-900'}>
        Veckans poäng: {points} ⭐
        {pendingText && <span className="text-base font-normal text-slate-500">{pendingText}</span>}
      </p>
    )
  }

  const goal = settings.points_goal
  const reached = points >= goal
  const approvedPct = Math.min(100, (points / goal) * 100)
  const pendingPct = Math.min(100 - approvedPct, (pendingPoints / goal) * 100)

  return (
    <div className="flex flex-col gap-1">
      {!compact && reached && (
        <p className="text-center text-2xl font-bold text-teal-700">
          Du har klarat veckan! {formatKr(settings.weekly_amount)} ⭐
        </p>
      )}
      <div
        className={`flex overflow-hidden rounded-full bg-slate-200 ${compact ? 'h-3' : 'h-6'}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={points}
        aria-label={`${points} av ${goal} poäng`}
      >
        <div className={reached ? 'bg-amber-400' : 'bg-teal-600'} style={{ width: `${approvedPct}%` }} />
        <div className="bg-teal-300" style={{ width: `${pendingPct}%` }} />
      </div>
      <div className={`flex justify-between gap-2 ${compact ? 'text-sm' : 'text-base'} text-slate-700`}>
        <span>
          <strong>{points}</strong> av {goal} poäng
          {pendingText && <span className="text-slate-500">{pendingText}</span>}
        </span>
        <span>
          {reached
            ? `Klart: ${formatKr(settings.weekly_amount)}`
            : compact
              ? `${formatKr(settings.weekly_amount)} vid målet`
              : `${formatKr(settings.weekly_amount)} när du når målet`}
        </span>
      </div>
    </div>
  )
}
