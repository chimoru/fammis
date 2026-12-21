import { useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText, TextField } from '../../components/ui.tsx'
import { useMe, useMembers } from '../../data/members.ts'
import { confirmDeleteTask, useDeleteTask, useSaveTask, useSetTaskActive, useTasks, WEEKDAY_NAMES } from '../../data/tasks.ts'
import type { Task, TaskRecurrence } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { toDateKey } from '../../lib/week.ts'

const EMOJIS = ['⭐', '🛏️', '🧹', '🍽️', '🧺', '🐶', '🪴', '🦷', '📚', '🎒', '🗑️', '🚿', '👕', '🧸', '🚲', '🎹']

/** Routes: /uppgifter/ny?barn=<member id> and /uppgifter/:taskId/redigera */
export default function TaskFormPage() {
  const { taskId } = useParams()
  const { data: tasks, isLoading } = useTasks()
  if (taskId && isLoading) return <p className="text-slate-500">Laddar …</p>
  const task = taskId ? tasks?.find((t) => t.id === taskId) : undefined
  if (taskId && !task) return <ErrorText>Uppgiften finns inte.</ErrorText>
  return <TaskForm key={taskId ?? 'new'} task={task} />
}

function TaskForm({ task }: { task: Task | undefined }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: me } = useMe()
  const { data: members = [] } = useMembers()
  const saveTask = useSaveTask()
  const setActive = useSetTaskActive()
  const deleteTask = useDeleteTask()
  const children = members.filter((m) => m.role === 'child')

  const [memberId, setMemberId] = useState(task?.member_id ?? params.get('barn') ?? '')
  const [title, setTitle] = useState(task?.title ?? '')
  const [emoji, setEmoji] = useState<string | null>(task?.emoji ?? '⭐')
  const [points, setPoints] = useState(String(task?.points ?? 10))
  const [recurrence, setRecurrence] = useState<TaskRecurrence>(task?.recurrence ?? 'daily')
  const [weekdays, setWeekdays] = useState<number[]>(task?.weekdays ?? [1, 2, 3, 4, 5, 6, 7])
  const [onceDate, setOnceDate] = useState(() => task?.once_date ?? toDateKey(new Date()))
  const [validationError, setValidationError] = useState<string | null>(null)

  function toggleDay(day: number) {
    setWeekdays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort(),
    )
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const pointsValue = Number(points)
    if (!memberId) return setValidationError('Välj vilket barn uppgiften gäller.')
    if (!title.trim()) return setValidationError('Uppgiften behöver en titel.')
    if (!Number.isInteger(pointsValue) || pointsValue < 0 || pointsValue > 1000) {
      return setValidationError('Poängen måste vara ett heltal mellan 0 och 1000.')
    }
    if (recurrence === 'daily' && weekdays.length === 0) return setValidationError('Välj minst en veckodag.')
    if (recurrence === 'once' && !onceDate) return setValidationError('Välj ett datum.')
    setValidationError(null)
    saveTask.mutate(
      {
        id: task?.id,
        householdId: me!.household_id,
        createdBy: me!.id,
        memberId,
        title: title.trim(),
        emoji,
        points: pointsValue,
        recurrence,
        weekdays: recurrence === 'daily' ? weekdays : [1, 2, 3, 4, 5, 6, 7],
        onceDate: recurrence === 'once' ? onceDate : null,
      },
      { onSuccess: () => navigate('/uppgifter/hantera', { replace: true }) },
    )
  }

  function archive() {
    if (!task || !window.confirm(`Arkivera "${task.title}"? Den försvinner från barnets vecka, men poäng som redan getts finns kvar.`)) return
    setActive.mutate({ id: task.id, active: false }, { onSuccess: () => navigate('/uppgifter/hantera', { replace: true }) })
  }

  function remove() {
    if (!task || !confirmDeleteTask(task.title)) return
    deleteTask.mutate(task.id, { onSuccess: () => navigate('/uppgifter/hantera', { replace: true }) })
  }

  const recurrenceOption = (value: TaskRecurrence, label: string) => (
    <button
      type="button"
      onClick={() => setRecurrence(value)}
      aria-pressed={recurrence === value}
      className={`flex-1 rounded-xl px-2 py-2 text-sm font-medium ${recurrence === value ? 'bg-teal-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300'}`}
    >
      {label}
    </button>
  )

  return (
    <>
      <PageHeader title={task ? 'Ändra uppgift' : 'Ny uppgift'} backTo="/uppgifter/hantera" />
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <ErrorText>{validationError}</ErrorText>
        <Card className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Barn
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-base"
            >
              <option value="">Välj barn</option>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.avatar_emoji ? `${c.avatar_emoji} ` : ''}
                  {c.display_name}
                </option>
              ))}
            </select>
          </label>
          <TextField label="Uppgift" placeholder="Till exempel Bädda sängen" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
          <TextField label="Poäng" inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ''))} />
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-slate-700">Bild</legend>
            <div className="flex flex-wrap gap-1">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  aria-pressed={emoji === e}
                  className={`h-10 w-10 rounded-lg text-xl ${emoji === e ? 'bg-teal-100 ring-2 ring-teal-600' : 'bg-slate-100'}`}
                >
                  {e}
                </button>
              ))}
            </div>
          </fieldset>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold text-slate-900">Hur ofta?</h2>
          <div className="flex gap-2">
            {recurrenceOption('daily', 'Dagligen')}
            {recurrenceOption('weekly', 'Varje vecka')}
            {recurrenceOption('once', 'En gång')}
          </div>
          {recurrence === 'daily' && (
            <div className="flex justify-between gap-1">
              {WEEKDAY_NAMES.map((name, i) => {
                const day = i + 1
                const on = weekdays.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    aria-pressed={on}
                    className={`h-11 flex-1 rounded-xl text-sm font-medium ${on ? 'bg-teal-700 text-white' : 'bg-white text-slate-500 ring-1 ring-slate-300'}`}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
          )}
          {recurrence === 'weekly' && (
            <p className="text-sm text-slate-600">Visas under "Veckans uppdrag" och ska vara klar senast söndag.</p>
          )}
          {recurrence === 'once' && (
            <TextField label="Datum" type="date" value={onceDate} onChange={(e) => setOnceDate(e.target.value)} />
          )}
        </Card>

        <ErrorText>{(saveTask.error || setActive.error || deleteTask.error) && errorMessage(saveTask.error ?? setActive.error ?? deleteTask.error)}</ErrorText>
        <Button type="submit" disabled={saveTask.isPending}>
          {saveTask.isPending ? 'Sparar …' : 'Spara'}
        </Button>
        {task && (
          <Button type="button" variant="danger" onClick={archive} disabled={setActive.isPending}>
            Arkivera uppgiften
          </Button>
        )}
        {task && (
          <button
            type="button"
            onClick={remove}
            disabled={deleteTask.isPending}
            className="min-h-11 text-sm font-medium text-red-700 underline disabled:opacity-60"
          >
            {deleteTask.isPending ? 'Tar bort …' : 'Ta bort helt, även poängen'}
          </button>
        )}
      </form>
    </>
  )
}
