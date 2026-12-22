import { formatKr } from '../data/allowance.ts'
import type { AllowanceSettings } from '../data/types.ts'

// The week's progress: approved points (solid) and points waiting for review
// ("på väg in", lighter, not counted yet). Without an active allowance it only
// shows the week's points.
export default function AllowanceMeter({
  points,
  pendingPoints,
  settings,
}: {
  points: number
  pendingPoints: number
  settings: AllowanceSettings | undefined
}) {
  const pendingText = pendingPoints > 0 ? `, +${pendingPoints} på väg in` : ''

  if (!settings?.active) {
    return (
      <p className="text-sm text-muted">
        <strong className="text-ink">{points}</strong> poäng den här veckan{pendingText}
      </p>
    )
  }

  const goal = settings.points_goal
  const reached = points >= goal
  const approvedPct = Math.min(100, (points / goal) * 100)
  const pendingPct = Math.min(100 - approvedPct, (pendingPoints / goal) * 100)

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-sand"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={points}
        aria-label={`${points} av ${goal} poäng`}
      >
        <div className={reached ? 'bg-sun' : 'bg-sage'} style={{ width: `${approvedPct}%` }} />
        <div className="bg-sage-light" style={{ width: `${pendingPct}%` }} />
      </div>
      <div className="flex justify-between gap-2 text-sm text-muted">
        <span>
          <strong className="text-ink">{points}</strong> av {goal} poäng{pendingText}
        </span>
        <span className="shrink-0">
          {reached ? `Klart: ${formatKr(settings.weekly_amount)}` : formatKr(settings.weekly_amount)}
        </span>
      </div>
    </div>
  )
}
