import type { TaskInstanceWithTask } from './types.ts'

// A super task ("Superuppgift") has one instance per chosen day. All of them must be
// approved for the week's points, which the database then puts on the last one.

export type SuperPartState = 'approved' | 'pending' | 'failed' | 'today' | 'later'

/** One super task's parts in the week shown. */
export interface SuperWeek {
  task: TaskInstanceWithTask['task']
  parts: TaskInstanceWithTask[]
  approved: number
  /** What was awarded when the week is done, otherwise what can be won. */
  points: number
  state: 'active' | 'done' | 'failed'
}

/** A part whose day has passed without being marked counts as failed. */
export function superPartState(part: TaskInstanceWithTask, todayKey: string): SuperPartState {
  if (part.status !== 'todo') return part.status
  if (part.due_date < todayKey) return 'failed'
  return part.due_date === todayKey ? 'today' : 'later'
}

/** The week's super tasks, each with its parts in date order. */
export function superWeeks(instances: TaskInstanceWithTask[], todayKey: string): SuperWeek[] {
  const byTask = new Map<string, TaskInstanceWithTask[]>()
  for (const instance of instances) {
    if (instance.task.is_super) byTask.set(instance.task_id, [...(byTask.get(instance.task_id) ?? []), instance])
  }
  return [...byTask.values()]
    .map((unsorted) => {
      const parts = unsorted.sort((a, b) => a.due_date.localeCompare(b.due_date))
      const approved = parts.filter((p) => p.status === 'approved').length
      const failed = parts.some((p) => superPartState(p, todayKey) === 'failed')
      const state: SuperWeek['state'] = failed ? 'failed' : approved === parts.length ? 'done' : 'active'
      const awarded = parts.reduce((sum, p) => sum + (p.points_awarded ?? 0), 0)
      return { task: parts[0].task, parts, approved, points: state === 'done' ? awarded : parts[0].task.points, state }
    })
    // Archived halfway: the days that are left are approved, but it was never a full week.
    .filter((week) => week.state !== 'done' || week.points > 0 || week.task.points === 0)
    .sort((a, b) => a.task.title.localeCompare(b.task.title, 'sv'))
}
