import { addDays } from 'date-fns'
import { fromDateKey, mondayOf, toDateKey } from '../lib/week.ts'
import type { Task } from './types.ts'

// The most points a child can earn in a week, so parents do not have to add it up by hand.

/** The parts of a task that decide its points. The task form passes its unsaved values. */
export type ScheduledTask = Pick<
  Task,
  'points' | 'recurrence' | 'weekdays' | 'once_date' | 'only_week' | 'is_super' | 'created_at'
>

export interface MaxPoints {
  /** Everything that repeats every week, counted for a whole week. */
  everyWeek: number
  /** This week and later ones whose maximum differs from `everyWeek`, in date order. */
  otherWeeks: { weekStart: string; points: number }[]
}

/** Points for a full week with the task. A super task pays once, when all its days are done. */
function fullWeekPoints(task: ScheduledTask): number {
  return task.recurrence === 'daily' && !task.is_super ? task.points * task.weekdays.length : task.points
}

/** Points in one given week. Follows task_schedule() in the database. */
function pointsInWeek(task: ScheduledTask, weekStart: string): number {
  if (task.recurrence !== 'once' && task.only_week && task.only_week !== weekStart) return 0
  const createdOn = toDateKey(new Date(task.created_at))
  const monday = fromDateKey(weekStart)
  const days = [1, 2, 3, 4, 5, 6, 7].filter((weekday) => {
    const day = toDateKey(addDays(monday, weekday - 1))
    if (day < createdOn) return false
    if (task.recurrence === 'once') return day === task.once_date
    return task.recurrence === 'weekly' ? weekday === 7 : task.weekdays.includes(weekday)
  }).length
  return task.is_super ? Math.min(days, 1) * task.points : days * task.points
}

/** What the task gives in the only week it exists, or in a full week. */
export function taskMaxPoints(task: ScheduledTask): number {
  return task.recurrence !== 'once' && task.only_week ? pointsInWeek(task, task.only_week) : fullWeekPoints(task)
}

/** `tasks`: one child's active tasks. */
export function maxPoints(tasks: ScheduledTask[], today: Date): MaxPoints {
  const thisWeek = toDateKey(mondayOf(today))
  const weeks = new Set([thisWeek])
  let everyWeek = 0
  for (const task of tasks) {
    if (task.recurrence === 'once') {
      if (task.once_date) weeks.add(toDateKey(mondayOf(fromDateKey(task.once_date))))
    } else if (task.only_week) weeks.add(task.only_week)
    else everyWeek += fullWeekPoints(task)
  }
  const otherWeeks = [...weeks]
    .filter((weekStart) => weekStart >= thisWeek)
    .sort()
    .map((weekStart) => ({ weekStart, points: tasks.reduce((sum, t) => sum + pointsInWeek(t, weekStart), 0) }))
    .filter((week) => week.points !== everyWeek)
  return { everyWeek, otherWeeks }
}
