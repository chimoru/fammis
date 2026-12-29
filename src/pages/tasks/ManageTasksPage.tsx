import { Fragment } from 'react'
import { Link } from 'react-router'
import Icon from '../../components/Icon.tsx'
import MaxPointsBox from '../../components/MaxPointsBox.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { Bone, Handoff, RowsSkeleton, TextBone } from '../../components/Skeleton.tsx'
import TaskIcon from '../../components/TaskIcon.tsx'
import { Card, ErrorText, ListHeading } from '../../components/ui.tsx'
import { byDayPart } from '../../data/dayParts.ts'
import { maxPoints } from '../../data/maxPoints.ts'
import { useMembers } from '../../data/members.ts'
import { confirmDeleteTask, scheduleLabel, useDeleteTask, useSetTaskActive, useTasks } from '../../data/tasks.ts'
import type { Task } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { useToday } from '../../lib/useToday.ts'
import { shortDateLabel } from '../../lib/week.ts'

// Uppgifter → Hantera: every child's tasks, with the most points a week can give, create, edit,
// archive, restore and delete.
export default function ManageTasksPage() {
  const { data: tasks, isLoading, error } = useTasks()
  const { data: members = [], isLoading: membersLoading } = useMembers()
  const today = useToday()
  const setActive = useSetTaskActive()
  const deleteTask = useDeleteTask()
  const children = members.filter((m) => m.role === 'child')
  const archived = tasks?.filter((t) => !t.active) ?? []

  return (
    <>
      <PageHeader title="Hantera uppgifter" backTo="/uppgifter" />
      <ErrorText>{(error || setActive.error || deleteTask.error) && errorMessage(error ?? setActive.error ?? deleteTask.error)}</ErrorText>

      <Handoff loading={isLoading || membersLoading} skeleton={<ManageSkeleton />}>
        {children.length === 0 && (
          <Card className="text-muted p-4">
            Lägg till barnen under{' '}
            <Link to="/installningar/familj" className="font-semibold text-sage">
              Inställningar → Familj
            </Link>{' '}
            först.
          </Card>
        )}

        <div className="flex flex-col gap-3">
          {children.map((child) => {
            const childTasks = tasks?.filter((t) => t.active && t.member_id === child.id) ?? []
            return (
              <section key={child.id}>
                <div className="mb-2 flex items-center gap-2">
                  <MemberAvatar member={child} size={40} />
                  <h2 className="flex-1 text-lg font-bold tracking-tight">{child.display_name}</h2>
                  <Link to={`/uppgifter/ny?barn=${child.id}`} className="flex min-h-11 items-center text-[15px] font-semibold text-sage">
                    Lägg till
                  </Link>
                </div>
                <Card className="divide-y divide-line overflow-hidden">
                  {childTasks.length > 0 && <MaxPointsBox label="Max per vecka" max={maxPoints(childTasks, today)} today={today} />}
                  {childTasks.length === 0 && <p className="px-4 py-3 text-muted">Inga uppgifter än.</p>}
                  {sections(childTasks).map(({ key, label, items }) => (
                    <Fragment key={key}>
                      <ListHeading>{label}</ListHeading>
                      {items.map((task) => (
                        <TaskRow key={task.id} task={task} />
                      ))}
                    </Fragment>
                  ))}
                </Card>
              </section>
            )
          })}

          {archived.length > 0 && (
            <details className="group rounded-3xl bg-white shadow-card">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                Arkiverade ({archived.length})
                <Icon name="chevronDown" className="transition group-open:rotate-180" />
              </summary>
              <div className="divide-y divide-line border-t border-line">
                {archived.map((task) => {
                  const child = members.find((m) => m.id === task.member_id)
                  return (
                    <div key={task.id} className="flex items-center gap-3 px-4 py-3">
                      <TaskIcon emoji={task.emoji} />
                      <span className="flex-1 text-muted">
                        {task.title}
                        <span className="block text-sm text-muted">{child?.display_name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActive.mutate({ id: task.id, active: true })}
                        disabled={setActive.isPending}
                        className="min-h-11 text-[15px] font-semibold text-sage"
                      >
                        Återställ
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmDeleteTask(task.title) && deleteTask.mutate(task.id)}
                        disabled={deleteTask.isPending}
                        className="min-h-11 text-[15px] font-semibold text-danger"
                      >
                        Ta bort
                      </button>
                    </div>
                  )
                })}
              </div>
            </details>
          )}
        </div>
      </Handoff>
    </>
  )
}

/** The same sections as the child sees: the parts of the day, then the week's missions. */
function sections(tasks: Task[]) {
  const weekly = tasks.filter((t) => t.recurrence === 'weekly')
  return [
    ...byDayPart(tasks.filter((t) => t.recurrence !== 'weekly'), (t) => t.day_part),
    ...(weekly.length > 0 ? [{ key: 'weekly', label: 'Veckans uppdrag', items: weekly }] : []),
  ]
}

function ManageSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {[1, 2].map((i) => (
        <section key={i}>
          <div className="mb-2 flex min-h-11 items-center gap-2 text-lg">
            <Bone className="h-10 w-10 rounded-full" />
            <TextBone className="w-28" />
          </div>
          <RowsSkeleton rows={4} lead="h-9 w-9" trailing="h-7 w-12" />
        </section>
      ))}
    </div>
  )
}

function TaskRow({ task }: { task: Task }) {
  return (
    <Link to={`/uppgifter/${task.id}/redigera`} className="flex items-center gap-3 px-4 py-3">
      <TaskIcon emoji={task.emoji} />
      <span className="flex-1">
        <span className="block font-semibold">{task.title}</span>
        <span className="block text-sm text-muted">{task.is_super && 'Superuppgift, '}
          {task.is_super ? scheduleLabel(task, shortDateLabel).toLowerCase() : scheduleLabel(task, shortDateLabel)}</span>
      </span>
      <span className="rounded-xl bg-sun-soft px-2.5 py-1 text-sm font-bold text-sun-ink">{task.points} p</span>
    </Link>
  )
}
