import { Link } from 'react-router'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { Card, ErrorText } from '../../components/ui.tsx'
import { useMembers } from '../../data/members.ts'
import { confirmDeleteTask, scheduleLabel, useDeleteTask, useSetTaskActive, useTasks } from '../../data/tasks.ts'
import type { Task } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { shortDateLabel } from '../../lib/week.ts'

// Uppgifter → Hantera: every child's tasks, with create, edit, archive, restore and delete.
export default function ManageTasksPage() {
  const { data: tasks, isLoading, error } = useTasks()
  const { data: members = [] } = useMembers()
  const setActive = useSetTaskActive()
  const deleteTask = useDeleteTask()
  const children = members.filter((m) => m.role === 'child')
  const archived = tasks?.filter((t) => !t.active) ?? []

  return (
    <>
      <PageHeader title="Hantera uppgifter" backTo="/uppgifter">
        <Link to="/uppgifter/ny" className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-medium text-white">
          + Ny
        </Link>
      </PageHeader>
      {isLoading && <p className="text-slate-500">Laddar …</p>}
      <ErrorText>{(error || setActive.error || deleteTask.error) && errorMessage(error ?? setActive.error ?? deleteTask.error)}</ErrorText>

      {children.length === 0 && (
        <Card className="text-slate-600">
          Lägg till barnen under{' '}
          <Link to="/installningar/familj" className="text-teal-700 underline">
            Inställningar → Familj
          </Link>{' '}
          först.
        </Card>
      )}

      <div className="flex flex-col gap-4">
        {children.map((child) => {
          const childTasks = tasks?.filter((t) => t.active && t.member_id === child.id) ?? []
          return (
            <section key={child.id}>
              <div className="mb-2 flex items-center gap-2">
                <MemberAvatar member={child} />
                <h2 className="flex-1 font-semibold text-slate-900">{child.display_name}</h2>
                <Link to={`/uppgifter/ny?barn=${child.id}`} className="text-sm text-teal-700">
                  + Lägg till
                </Link>
              </div>
              <Card className="divide-y divide-slate-100 p-0">
                {childTasks.length === 0 && <p className="px-4 py-3 text-slate-500">Inga uppgifter än.</p>}
                {childTasks.map((task) => (
                  <TaskRow key={task.id} task={task} />
                ))}
              </Card>
            </section>
          )
        })}

        {archived.length > 0 && (
          <details className="rounded-2xl bg-white shadow-sm">
            <summary className="cursor-pointer px-4 py-3 font-medium text-slate-700">Arkiverade ({archived.length})</summary>
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {archived.map((task) => {
                const child = members.find((m) => m.id === task.member_id)
                return (
                  <div key={task.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="text-2xl" aria-hidden>
                      {task.emoji ?? '⭐'}
                    </span>
                    <span className="flex-1 text-slate-600">
                      {task.title}
                      <span className="block text-sm text-slate-400">{child?.display_name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActive.mutate({ id: task.id, active: true })}
                      disabled={setActive.isPending}
                      className="text-sm text-teal-700"
                    >
                      Återställ
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmDeleteTask(task.title) && deleteTask.mutate(task.id)}
                      disabled={deleteTask.isPending}
                      className="text-sm text-red-700"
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
    </>
  )
}

function TaskRow({ task }: { task: Task }) {
  return (
    <Link to={`/uppgifter/${task.id}/redigera`} className="flex items-center gap-3 px-4 py-3">
      <span className="text-2xl" aria-hidden>
        {task.emoji ?? '⭐'}
      </span>
      <span className="flex-1">
        <span className="block font-medium text-slate-900">{task.title}</span>
        <span className="block text-sm text-slate-500">{scheduleLabel(task, shortDateLabel)}</span>
      </span>
      <span className="text-sm font-semibold text-amber-600">{task.points} p</span>
    </Link>
  )
}
