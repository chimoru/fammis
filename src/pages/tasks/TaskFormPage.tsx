import { addWeeks } from 'date-fns'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import MaxPointsBox from '../../components/MaxPointsBox.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { FieldsSkeleton, Handoff } from '../../components/Skeleton.tsx'
import TaskIcon from '../../components/TaskIcon.tsx'
import { Button, Card, ErrorText, TextField } from '../../components/ui.tsx'
import { DAY_PARTS } from '../../data/dayParts.ts'
import { maxPoints, taskMaxPoints, type ScheduledTask } from '../../data/maxPoints.ts'
import { useMe, useMembers } from '../../data/members.ts'
import { confirmDeleteTask, useDeleteTask, useSaveTask, useSetTaskActive, useTasks, WEEKDAY_NAMES } from '../../data/tasks.ts'
import { DEFAULT_TASK_EMOJI, TASK_ICONS, taskIconKey } from '../../data/taskIcons.ts'
import type { DayPart, Task, TaskRecurrence } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { useToday } from '../../lib/useToday.ts'
import { fromDateKey, mondayOf, toDateKey, weekNumber, weekRangeLabel } from '../../lib/week.ts'

const WEEKS_AHEAD = 4

/** Routes: /uppgifter/ny?barn=<member id> and /uppgifter/:taskId/redigera */
export default function TaskFormPage() {
  const { taskId } = useParams()
  const { data: tasks, isLoading } = useTasks()
  const task = taskId ? tasks?.find((t) => t.id === taskId) : undefined
  return (
    <Handoff
      loading={!!taskId && isLoading}
      skeleton={
        <>
          <PageHeader title="Ändra uppgift" backTo="/uppgifter/hantera" />
          <FieldsSkeleton fields={5} />
        </>
      }
    >
      {taskId && !task ? <ErrorText>Uppgiften finns inte.</ErrorText> : <TaskForm key={taskId ?? 'new'} task={task} />}
    </Handoff>
  )
}

function TaskForm({ task }: { task: Task | undefined }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: me } = useMe()
  const { data: members = [] } = useMembers()
  const { data: tasks } = useTasks()
  const saveTask = useSaveTask()
  const setActive = useSetTaskActive()
  const deleteTask = useDeleteTask()
  const children = members.filter((m) => m.role === 'child')

  const [memberId, setMemberId] = useState(task?.member_id ?? params.get('barn') ?? '')
  const [title, setTitle] = useState(task?.title ?? '')
  const [emoji, setEmoji] = useState(task?.emoji ?? DEFAULT_TASK_EMOJI)
  const [points, setPoints] = useState(String(task?.points ?? 10))
  const [recurrence, setRecurrence] = useState<TaskRecurrence>(task?.recurrence ?? 'daily')
  const [weekdays, setWeekdays] = useState<number[]>(task?.weekdays ?? [1, 2, 3, 4, 5, 6, 7])
  const [onceDate, setOnceDate] = useState(() => task?.once_date ?? toDateKey(new Date()))
  // Chosen when the task is created; it cannot be changed afterwards.
  const [isSuper, setIsSuper] = useState(task?.is_super ?? false)
  const [onlyWeek, setOnlyWeek] = useState<string | null>(task?.only_week ?? null)
  const [dayPart, setDayPart] = useState<DayPart>(task?.day_part ?? 'day')
  const [validationError, setValidationError] = useState<string | null>(null)

  const today = useToday()
  const thisWeek = mondayOf(today)
  const weekOptions = Array.from({ length: WEEKS_AHEAD + 1 }, (_, i) => toDateKey(addWeeks(thisWeek, i)))
  if (task?.only_week && !weekOptions.includes(task.only_week)) weekOptions.unshift(task.only_week)

  // The child's maximum as it will be when the form is saved.
  const child = children.find((c) => c.id === memberId)
  const draft: ScheduledTask = {
    points: Number(points),
    recurrence,
    weekdays,
    once_date: onceDate,
    only_week: onlyWeek,
    is_super: isSuper,
    created_at: task?.created_at ?? today.toISOString(),
  }
  const otherTasks = tasks?.filter((t) => t.active && t.member_id === memberId && t.id !== task?.id)

  function chooseKind(value: boolean) {
    setIsSuper(value)
    if (value) setRecurrence('daily')
  }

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
        isSuper,
        onlyWeek: recurrence === 'once' ? null : onlyWeek,
        dayPart,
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

  return (
    <>
      <PageHeader
        title={`${task ? 'Ändra' : 'Ny'} ${isSuper ? 'Superuppgift' : 'uppgift'}`}
        backTo="/uppgifter/hantera"
        pinned={
          child &&
          otherTasks && (
            <MaxPointsBox label={`Max per vecka för ${child.display_name}`} max={maxPoints([...otherTasks, draft], today)} today={today} className="rounded-2xl">
              <p className="flex justify-between gap-3 text-sm">
                Den här uppgiften ger
                <span className="shrink-0 font-semibold">{taskMaxPoints(draft)} p</span>
              </p>
            </MaxPointsBox>
          )
        }
      />
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <ErrorText>{validationError}</ErrorText>
        {!task && (
          <Card className="flex flex-col gap-3 p-4">
            <Segments>
              <Segment selected={!isSuper} onSelect={() => chooseKind(false)}>
                Vanlig uppgift
              </Segment>
              <Segment selected={isSuper} onSelect={() => chooseKind(true)}>
                Superuppgift
              </Segment>
            </Segments>
            {isSuper && (
              <p className="text-sm text-muted">
                Barnet ska klara uppgiften varje vald dag. Poängen delas ut när alla dagar i veckan är godkända. Missas en dag misslyckas
                Superuppgiften för veckan.
              </p>
            )}
          </Card>
        )}
        <Card className="flex flex-col gap-3 p-4">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Barn
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="field w-full"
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
          <TextField label="Uppgift" placeholder={isSuper ? 'Till exempel Lägga sig utan tjat' : 'Till exempel Bädda sängen'} required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
          <TextField label={isSuper ? 'Poäng när alla dagar är klara' : 'Poäng'} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ''))} />
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-ink">Bild</legend>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {TASK_ICONS.map((icon) => {
                const selected = taskIconKey(emoji) === icon.key
                return (
                  <button
                    key={icon.key}
                    type="button"
                    onClick={() => setEmoji(icon.emoji)}
                    aria-pressed={selected}
                    aria-label={icon.name}
                    className={`flex h-16 items-center justify-center rounded-2xl ${selected ? 'bg-sage-soft ring-2 ring-sage' : 'bg-paper'}`}
                  >
                    <TaskIcon emoji={icon.emoji} className="h-11 w-11" />
                  </button>
                )
              })}
            </div>
          </fieldset>
        </Card>

        <Card className="flex flex-col gap-3 p-4">
          <h2 className="text-lg font-bold tracking-tight">{isSuper ? 'Vilka dagar?' : 'När?'}</h2>
          {!isSuper && (
            <Segments>
              <Segment selected={recurrence === 'daily'} onSelect={() => setRecurrence('daily')}>
                Dagligen
              </Segment>
              <Segment selected={recurrence === 'weekly'} onSelect={() => setRecurrence('weekly')}>
                Veckouppdrag
              </Segment>
              <Segment selected={recurrence === 'once'} onSelect={() => setRecurrence('once')}>
                Ett datum
              </Segment>
            </Segments>
          )}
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
                    className={`h-11 flex-1 rounded-xl text-sm font-semibold ${on ? 'bg-sage text-white' : 'bg-paper text-muted'}`}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
          )}
          {recurrence === 'weekly' && (
            <p className="text-sm text-muted">Visas under "Veckans uppdrag" och ska vara klar senast söndag.</p>
          )}
          {recurrence === 'once' && (
            <TextField label="Datum" type="date" value={onceDate} onChange={(e) => setOnceDate(e.target.value)} />
          )}
        </Card>

        {recurrence !== 'weekly' && (
          <Card className="flex flex-col gap-3 p-4">
            <h2 className="text-lg font-bold tracking-tight">Tid på dagen</h2>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-paper p-1">
              {DAY_PARTS.map(({ key, label }) => (
                <Segment key={key} selected={dayPart === key} onSelect={() => setDayPart(key)}>
                  {label}
                </Segment>
              ))}
            </div>
          </Card>
        )}

        {recurrence !== 'once' && (
          <Card className="flex flex-col gap-3 p-4">
            <h2 className="text-lg font-bold tracking-tight">Återkommer den?</h2>
            <Segments>
              <Segment selected={!onlyWeek} onSelect={() => setOnlyWeek(null)}>
                Varje vecka
              </Segment>
              <Segment selected={!!onlyWeek} onSelect={() => setOnlyWeek(onlyWeek ?? toDateKey(thisWeek))}>
                Bara en vecka
              </Segment>
            </Segments>
            {onlyWeek && (
              <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                Vecka
                <select value={onlyWeek} onChange={(e) => setOnlyWeek(e.target.value)} className="field w-full">
                  {weekOptions.map((key) => (
                    <option key={key} value={key}>
                      {key === toDateKey(thisWeek) ? 'Den här veckan' : `Vecka ${weekNumber(fromDateKey(key))}`} ({weekRangeLabel(fromDateKey(key))})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!task && isSuper && (!onlyWeek || onlyWeek === toDateKey(thisWeek)) && (
              <p className="text-sm text-muted">Den här veckan räknas dagarna från och med i dag.</p>
            )}
          </Card>
        )}

        <ErrorText>{(saveTask.error || setActive.error || deleteTask.error) && errorMessage(saveTask.error ?? setActive.error ?? deleteTask.error)}</ErrorText>
        <Button type="submit" disabled={saveTask.isPending}>
          {saveTask.isPending ? 'Sparar …' : 'Spara'}
        </Button>
        {task && (
          <Button type="button" variant="secondary" onClick={archive} disabled={setActive.isPending}>
            Arkivera uppgiften
          </Button>
        )}
        {task && (
          <button
            type="button"
            onClick={remove}
            disabled={deleteTask.isPending}
            className="min-h-11 font-semibold text-danger disabled:opacity-60"
          >
            {deleteTask.isPending ? 'Tar bort …' : 'Ta bort helt, även poängen'}
          </button>
        )}
      </form>
    </>
  )
}

/** A row of choices where one is selected. */
function Segments({ children }: { children: ReactNode }) {
  return <div className="flex gap-1 rounded-2xl bg-paper p-1">{children}</div>
}

function Segment({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex-1 min-h-11 rounded-xl px-2 py-2 text-[15px] ${selected ? 'bg-white font-semibold text-sage shadow-card' : 'font-medium text-muted'}`}
    >
      {children}
    </button>
  )
}
