import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays } from 'date-fns'
import { fromDateKey, toDateKey, weekNumber } from '../lib/week.ts'
import { supabase } from '../lib/supabase.ts'
import type { DayPart, Task, TaskInstanceWithTask, TaskRecurrence } from './types.ts'

const keys = {
  tasks: ['tasks'] as const,
  instances: ['task-instances'] as const,
  week: (weekStart: string, memberId?: string) => ['task-instances', 'week', weekStart, memberId ?? 'all'] as const,
  pending: ['task-instances', 'pending'] as const,
  points: ['weekly-points'] as const,
}

const INSTANCE_SELECT = '*, task:tasks(id, title, emoji, points, recurrence, is_super, only_week, day_part)'

/** Tasks the caller may see (parents: all in the household; a child: its own). */
export function useTasks() {
  return useQuery({
    queryKey: keys.tasks,
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('*').order('title')
      if (error) throw error
      return data as Task[]
    },
  })
}

export interface TaskInput {
  id?: string
  householdId: string
  memberId: string
  createdBy: string
  title: string
  emoji: string | null
  points: number
  recurrence: TaskRecurrence
  weekdays: number[]
  onceDate: string | null
  /** Only used when the task is created. */
  isSuper: boolean
  /** Monday of the only week it exists, null = every week. */
  onlyWeek: string | null
  dayPart: DayPart
}

export function useSaveTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: TaskInput) => {
      const fields = {
        member_id: input.memberId,
        title: input.title,
        emoji: input.emoji,
        points: input.points,
        recurrence: input.recurrence,
        weekdays: input.weekdays,
        once_date: input.recurrence === 'once' ? input.onceDate : null,
        only_week: input.recurrence === 'once' ? null : input.onlyWeek,
        day_part: input.dayPart,
      }
      const { error } = input.id
        ? await supabase.from('tasks').update(fields).eq('id', input.id)
        : await supabase
            .from('tasks')
            .insert({ ...fields, is_super: input.isSuper, household_id: input.householdId, created_by: input.createdBy })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.tasks })
      queryClient.invalidateQueries({ queryKey: keys.instances })
    },
  })
}

/** Archive (false) or restore (true) a task. Archiving keeps its history and points. */
export function useSetTaskActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; active: boolean }) => {
      const { error } = await supabase.from('tasks').update({ active: input.active }).eq('id', input.id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.tasks })
      queryClient.invalidateQueries({ queryKey: keys.instances })
    },
  })
}

/**
 * Delete a task for good, with every time it was done and the points it gave
 * (delete_task RPC, parents only). Closed weeks keep their locked result.
 */
export function useDeleteTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_task', { p_task_id: id })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.tasks })
      queryClient.invalidateQueries({ queryKey: keys.instances })
      queryClient.invalidateQueries({ queryKey: keys.points })
    },
  })
}

/**
 * The instances of one week (optionally one member). Creates missing instances
 * first with ensure_task_instances(), as PLAN.md says, whenever a week is shown.
 */
export function useWeekInstances(weekStart: string, memberId?: string, refetchInterval?: number) {
  return useQuery({
    queryKey: keys.week(weekStart, memberId),
    refetchInterval,
    queryFn: async () => {
      const { error: ensureError } = await supabase.rpc('ensure_task_instances', { p_week_start: weekStart })
      if (ensureError) throw ensureError
      let query = supabase
        .from('task_instances')
        .select(INSTANCE_SELECT)
        .gte('due_date', weekStart)
        .lte('due_date', toDateKey(addDays(fromDateKey(weekStart), 6)))
        .order('due_date')
      if (memberId) query = query.eq('member_id', memberId)
      const { data, error } = await query
      if (error) throw error
      return data as TaskInstanceWithTask[]
    },
  })
}

/**
 * Points waiting for review ("på väg in"). A super task's parts are left out: they give
 * nothing until every day of the week is approved.
 */
export function pendingPoints(instances: TaskInstanceWithTask[]): number {
  return instances.reduce((sum, i) => sum + (i.status === 'pending' && !i.task.is_super ? i.task.points : 0), 0)
}

/** Everything waiting for a parent's review ("Att granska"), oldest first. */
export function usePendingInstances() {
  return useQuery({
    queryKey: keys.pending,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('task_instances')
        .select(INSTANCE_SELECT)
        .eq('status', 'pending')
        .order('due_date')
        .order('completed_at')
      if (error) throw error
      return data as TaskInstanceWithTask[]
    },
  })
}

/** Approved points per member for the weeks from `fromWeek` on: Map "member|week" → points. */
export function useWeeklyPoints(fromWeek: string) {
  return useQuery({
    queryKey: [...keys.points, fromWeek],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('weekly_points')
        .select('member_id, week_start, points')
        .gte('week_start', fromWeek)
      if (error) throw error
      return data as { member_id: string; week_start: string; points: number }[]
    },
  })
}

function useInstanceMutation(rpc: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (instanceId: string) => {
      const { error } = await supabase.rpc(rpc, { p_instance_id: instanceId })
      if (error) throw error
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: keys.instances })
      queryClient.invalidateQueries({ queryKey: keys.points })
    },
  })
}

/** Child: todo → waiting for review. */
export const useCompleteTask = () => useInstanceMutation('complete_task')
/** Child: waiting → todo. */
export const useUndoComplete = () => useInstanceMutation('undo_complete')
/** Parent: waiting (or todo, on the child's behalf) → approved. */
export const useApproveTask = () => useInstanceMutation('approve_task')
/** Parent: waiting → todo ("Ej utfört"). A super task's part: waiting or todo → failed. */
export const useRejectTask = () => useInstanceMutation('reject_task')

const WEEKDAY_NAMES = ['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön']

/** "Varje dag", "mån, ons, fre, bara vecka 53", "Veckouppdrag" or "En gång 24 dec". */
export function scheduleLabel(
  task: Pick<Task, 'recurrence' | 'weekdays' | 'once_date' | 'only_week'>,
  formatDate: (key: string) => string,
): string {
  if (task.recurrence === 'once') return `En gång ${task.once_date ? formatDate(task.once_date) : ''}`
  const days = task.recurrence === 'weekly' ? 'Veckouppdrag' : weekdaysLabel(task.weekdays)
  return task.only_week ? `${days}, bara vecka ${weekNumber(fromDateKey(task.only_week))}` : days
}

function weekdaysLabel(weekdays: number[]): string {
  const days = [...weekdays].sort()
  if (days.length === 7) return 'Varje dag'
  if (days.join() === '1,2,3,4,5') return 'Vardagar'
  if (days.join() === '6,7') return 'Helger'
  return days.map((d) => WEEKDAY_NAMES[d - 1]).join(', ')
}

export { WEEKDAY_NAMES }

/** Asks before deleting: it cannot be undone and the points disappear. */
export function confirmDeleteTask(title: string): boolean {
  return window.confirm(
    `Ta bort "${title}" helt?\n\nAlla gånger den gjorts och poängen den gett försvinner också. Det går inte att ångra.`,
  )
}
