import { useApproveTask, useRejectTask } from '../data/tasks.ts'
import type { Member, TaskInstanceWithTask } from '../data/types.ts'
import { errorMessage } from '../lib/errors.ts'
import { dayLabel, fromDateKey } from '../lib/week.ts'
import MemberAvatar from './MemberAvatar.tsx'
import { ErrorText } from './ui.tsx'

// One task instance as a parent sees it, with the actions that fit its status:
//   todo     → "Markera klar" (approves on the child's behalf)
//   pending  → "Bekräfta" / "Ej utfört"
//   approved → shows the points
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

  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        {child ? (
          <MemberAvatar member={child} />
        ) : (
          <span className="w-8 text-center text-2xl" aria-hidden>
            {task.emoji ?? '⭐'}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-slate-900">
            {child && <span aria-hidden>{task.emoji ?? '⭐'} </span>}
            {task.title}
          </span>
          <span className="block text-sm text-slate-500">
            {child && `${child.display_name} · `}
            {showDate && (task.recurrence === 'weekly' ? 'veckans uppdrag · ' : `${dayLabel(fromDateKey(instance.due_date))} · `)}
            {task.points} p
            {instance.rejected_count > 0 && ` · ej utfört ${instance.rejected_count}×`}
          </span>
        </span>
        {instance.status === 'approved' && (
          <span className="text-sm font-semibold text-amber-600">⭐ +{instance.points_awarded}</span>
        )}
      </div>
      {instance.status === 'pending' && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => approve.mutate(instance.id)}
            disabled={busy}
            className="min-h-11 flex-1 rounded-xl bg-teal-700 font-medium text-white disabled:opacity-50"
          >
            Bekräfta
          </button>
          <button
            type="button"
            onClick={() => reject.mutate(instance.id)}
            disabled={busy}
            className="min-h-11 flex-1 rounded-xl bg-white font-medium text-red-700 ring-1 ring-red-300 disabled:opacity-50"
          >
            Ej utfört
          </button>
        </div>
      )}
      {instance.status === 'todo' && (
        <button
          type="button"
          onClick={() => approve.mutate(instance.id)}
          disabled={busy}
          className="self-start text-sm text-teal-700 disabled:opacity-50"
        >
          Markera klar för {child?.display_name ?? 'barnet'}
        </button>
      )}
      <ErrorText>{(approve.error || reject.error) && errorMessage(approve.error ?? reject.error)}</ErrorText>
    </div>
  )
}
