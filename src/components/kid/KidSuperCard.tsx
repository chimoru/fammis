import { useCompleteTask, useUndoComplete } from '../../data/tasks.ts'
import { superPartState, type SuperPartState, type SuperWeek } from '../../data/superTasks.ts'
import { playCoinSound } from '../../lib/coinSound.ts'
import { errorMessage } from '../../lib/errors.ts'
import { dayLabel, fromDateKey, weekdayShort } from '../../lib/week.ts'
import TaskIcon from '../TaskIcon.tsx'
import { ErrorText } from '../ui.tsx'
import { SnowCap } from './christmas.tsx'
import { CheckIcon, CrossIcon, HourglassIcon } from './KidIcons.tsx'
import StarIcon from './StarIcon.tsx'

const PART_STYLES: Record<SuperPartState, string> = {
  approved: 'border-kid-ink bg-kid-sun',
  pending: 'border-dashed border-[#C98A00] bg-kid-sun-light text-[#6B4A00]',
  failed: 'border-kid-berry bg-kid-berry-light text-kid-berry',
  today: 'border-kid-ink bg-white',
  later: 'border-white/50 bg-white/15',
}
const PART_LABELS: Record<SuperPartState, string> = {
  approved: 'klar',
  pending: 'väntar på mamma eller pappa',
  failed: 'inte klarad',
  today: 'i dag',
  later: 'kommer',
}

/** "Superuppgift": one circle per day; every day must be managed to get the stars. */
export default function KidSuperCard({
  week,
  todayKey,
  open,
  snow,
}: {
  week: SuperWeek
  todayKey: string
  /** The child is looking at today, so today's part can be marked as done. */
  open: boolean
  snow: boolean
}) {
  const complete = useCompleteTask()
  const undo = useUndoComplete()
  const busy = complete.isPending || undo.isPending
  const { task, parts, approved, points, state } = week
  const today = open ? parts.find((p) => p.due_date === todayKey) : undefined
  const stars = `${points} ${points === 1 ? 'stjärna' : 'stjärnor'}`

  return (
    <section
      aria-label={`Superuppgift: ${task.title}`}
      className={`kid-sticker relative flex flex-col gap-4 rounded-[36px] p-5 text-white sm:p-6 ${state === 'failed' ? 'bg-kid-muted' : 'bg-kid-purple'}`}
    >
      {snow && <SnowCap />}
      <div className="flex items-center gap-3 sm:gap-5">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-4 border-kid-ink bg-[#E4DAFF] sm:h-20 sm:w-20 sm:rounded-3xl" aria-hidden>
          <TaskIcon emoji={task.emoji} className="h-11 w-11 sm:h-14 sm:w-14" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold text-kid-sun-light sm:text-xl">Superuppgift</p>
          <h2 className="text-[26px] leading-tight font-bold break-words sm:text-4xl">{task.title}</h2>
        </div>
      </div>

      <ul className="flex gap-1.5 sm:gap-3">
        {parts.map((part) => {
          const partState = superPartState(part, todayKey)
          const day = fromDateKey(part.due_date)
          return (
            <li key={part.id} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="text-sm font-semibold uppercase sm:text-base" aria-hidden="true">
                {weekdayShort(day).slice(0, 3)}
              </span>
              <span
                role="img"
                aria-label={`${dayLabel(day)}: ${PART_LABELS[partState]}`}
                className={`flex aspect-square w-full max-w-16 items-center justify-center rounded-full border-[3px] sm:border-4 ${PART_STYLES[partState]}`}
              >
                {partState === 'approved' && <StarIcon size={24} fill="#FFFFFF" />}
                {partState === 'pending' && <HourglassIcon />}
                {partState === 'failed' && <CrossIcon />}
              </span>
            </li>
          )
        })}
      </ul>

      {state === 'done' ? (
        <p className="kid-pop flex items-center justify-center gap-3 rounded-3xl border-4 border-kid-ink bg-kid-sun px-4 py-3 text-2xl font-bold text-kid-ink sm:text-3xl">
          <StarIcon size={32} fill="#FFFFFF" />
          Superklar! +{stars}
        </p>
      ) : state === 'failed' ? (
        <p className="text-xl leading-snug font-semibold">
          Det gick inte hela vägen den här veckan. {task.only_week ? 'Bra kämpat ändå!' : 'Ny chans på måndag!'}
        </p>
      ) : (
        <>
          <p className="flex items-start gap-2 text-xl leading-snug font-semibold">
            <span className="mt-0.5 shrink-0">
              <StarIcon size={24} />
            </span>
            {approved > 0 ? `${approved} av ${parts.length} dagar klara. ` : ''}Klara alla dagar så får du {stars}!
          </p>
          {today?.status === 'todo' && (
            <button
              type="button"
              onClick={() => {
                playCoinSound()
                complete.mutate(today.id)
              }}
              disabled={busy}
              className="kid-press flex min-h-16 w-full items-center justify-center gap-2 rounded-3xl border-4 border-kid-ink bg-kid-grass px-6 text-3xl font-bold text-white disabled:opacity-60"
            >
              <CheckIcon />
              Klar i dag!
            </button>
          )}
          {today?.status === 'pending' && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span className="kid-pop flex items-center gap-2 rounded-2xl border-[3px] border-[#C98A00] bg-kid-sun-light px-4 py-2 text-lg font-semibold text-[#6B4A00]">
                <HourglassIcon />
                Väntar på mamma/pappa
              </span>
              <button type="button" onClick={() => undo.mutate(today.id)} disabled={busy} className="ml-auto min-h-11 px-2 text-lg font-semibold underline">
                Ångra
              </button>
            </div>
          )}
        </>
      )}
      <ErrorText>{(complete.error || undo.error) && errorMessage(complete.error ?? undo.error)}</ErrorText>
    </section>
  )
}
