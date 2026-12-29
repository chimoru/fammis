import { useApproveTask, useRejectTask } from '../data/tasks.ts'
import type { Member, TaskInstanceWithTask } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { useTodayKey } from '../lib/useToday.ts'
import { dayLabel, fromDateKey } from '../lib/week.ts'
import Icon from './Icon.tsx'
import MemberAvatar from './MemberAvatar.tsx'
import TaskIcon from './TaskIcon.tsx'
import { Button, ErrorText } from './ui.tsx'

function dueDayLabel(dueDate: string, todayKey: string): string {
  return dueDate === todayKey ? 'i dag' : dayLabel(fromDateKey(dueDate))
}

// One task instance as a parent sees it, with the actions that fit its status:
//   todo     → "Markera klar" (approves on the child's behalf)
//   pending  → "Bekräfta" / "Ej utfört"
//   approved → shows the points
// A part of a super task gives no points of its own. "Ej utfört" on it loses the whole
// week's super task (failed), but the parent can still mark the day as done afterwards.
export default function ParentTaskRow({
  instance,
  child,
  showDate,
}: {
  instance: TaskInstanceWithTask
  child?: Member
  showDate?: boolean
}) {
  const approve = useApproveTask()
  const reject = useRejectTask()
  const busy = approve.isPending || reject.isPending
  const { task } = instance

  const todayKey = useTodayKey()
  const openPart = task.is_super && instance.status === 'todo'
  const missed = openPart && instance.due_date < todayKey

  function handleReject() {
    if (
      task.is_super &&
      !window.confirm(`Ej utfört ${dueDayLabel(instance.due_date, todayKey)}? Då misslyckas Superuppgiften "${task.title}" för hela veckan.`)
    ) {
      return
    }
    reject.mutate(instance.id)
  }

  const details = [
    child?.display_name,
    showDate && (task.recurrence === 'weekly' ? 'veckans uppdrag' : dueDayLabel(instance.due_date, todayKey)),
    task.is_super ? 'del av Superuppgift' : `${task.points} poäng`,
    !task.is_super && instance.rejected_count > 0 && `ej utfört ${instance.rejected_count} ${instance.rejected_count === 1 ? 'gång' : 'gånger'}`,
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3.5">
        {child && <MemberAvatar member={child} size={48} />}
        {!child && <TaskIcon emoji={task.emoji} />}
        <span className="min-w-0 flex-1">
          <span className="block leading-tight font-semibold break-words">{task.title}</span>
          <span className="mt-0.5 block text-[15px] leading-snug text-muted">{details.join(', ')}</span>
        </span>
        {child && <TaskIcon emoji={task.emoji} />}
        {instance.status === 'approved' && (
          <span className="flex items-center gap-1 rounded-xl bg-sun-soft px-2.5 py-1 text-[15px] font-bold text-sun-ink">
            {task.is_super ? (
              <>
                <Icon name="check" size={15} />
                Klar
              </>
            ) : (
              <>
                <Icon name="star" size={15} filled className="text-sun" />+{instance.points_awarded}
              </>
            )}
          </span>
        )}
        {(instance.status === 'failed' || missed) && (
          <span className="rounded-xl bg-danger-soft px-2.5 py-1 text-[15px] font-bold text-danger">{missed ? 'Missad' : 'Ej utfört'}</span>
        )}
      </div>
      {instance.status === 'pending' && (
        <div className="flex gap-2">
          <Button type="button" className="flex-1" onClick={() => approve.mutate(instance.id)} disabled={busy}>
            <Icon name="check" size={20} />
            Bekräfta
          </Button>
          <Button type="button" variant="secondary" className="flex-1" onClick={handleReject} disabled={busy}>
            Ej utfört
          </Button>
        </div>
      )}
      {(instance.status === 'todo' || instance.status === 'failed') && (
        <div className="-my-2 flex justify-between gap-4">
          <button
            type="button"
            onClick={() => approve.mutate(instance.id)}
            disabled={busy}
            className="min-h-11 text-[15px] font-semibold text-sage disabled:opacity-50"
          >
            Markera klar för {child?.display_name ?? 'barnet'}
          </button>
          {openPart && instance.due_date === todayKey && (
            <button
              type="button"
              onClick={handleReject}
              disabled={busy}
              className="min-h-11 text-[15px] font-semibold text-danger disabled:opacity-50"
            >
              Ej utfört
            </button>
          )}
        </div>
      )}
      <ErrorText>{(approve.error || reject.error) && errorMessage(approve.error ?? reject.error)}</ErrorText>
    </div>
  )
}
