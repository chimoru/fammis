import { format, isSameDay } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/authContext.ts'
import AllowanceMeter from '../../components/AllowanceMeter.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import { ErrorText, FullScreenLoader } from '../../components/ui.tsx'
import { useAllowanceSettings } from '../../data/allowance.ts'
import { fetchKidProfiles } from '../../data/kids.ts'
import { useCompleteTask, useUndoComplete, useWeekInstances } from '../../data/tasks.ts'
import type { Member, TaskInstanceWithTask } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { FunctionError } from '../../lib/functions.ts'
import { supabase } from '../../lib/supabase.ts'
import { mondayOf, toDateKey, weekDays, weekNumber } from '../../lib/week.ts'

// The child's page: this week's tasks, "Veckans uppdrag" and the allowance meter.
// The real, more playful design comes later; components are kept simple.
export default function KidHomePage({ me }: { me: Member }) {
  const [today] = useState(() => new Date())
  const todayKey = toDateKey(today)
  const monday = mondayOf(today)
  const weekStart = toDateKey(monday)
  const [selectedDay, setSelectedDay] = useState(todayKey)
  // Refresh every 30 s so approvals from a parent show up by themselves.
  const { data: instances, isLoading, error } = useWeekInstances(weekStart, me.id, 30_000)
  const { data: settings } = useAllowanceSettings()
  useSignOutIfDeviceRevoked()

  if (isLoading) return <FullScreenLoader />

  const daily = instances?.filter((i) => i.task.recurrence !== 'weekly') ?? []
  const weekly = instances?.filter((i) => i.task.recurrence === 'weekly') ?? []
  const points = instances?.reduce((sum, i) => sum + (i.status === 'approved' ? (i.points_awarded ?? 0) : 0), 0) ?? 0
  const pendingPoints = instances?.reduce((sum, i) => sum + (i.status === 'pending' ? i.task.points : 0), 0) ?? 0
  const dayItems = daily.filter((i) => i.due_date === selectedDay)

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-5 p-4 pb-10">
      <header className="flex items-center gap-3">
        <span className="scale-125 p-1">
          <MemberAvatar member={me} />
        </span>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900">Hej {me.display_name}!</h1>
          <p className="text-slate-500 first-letter:uppercase">
            {format(today, 'EEEE d MMMM', { locale: sv })} · vecka {weekNumber(monday)}
          </p>
        </div>
      </header>

      <section className="rounded-3xl bg-white p-4 shadow-sm">
        <AllowanceMeter points={points} pendingPoints={pendingPoints} settings={settings?.get(me.id)} />
      </section>

      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <nav aria-label="Veckans dagar" className="grid grid-cols-7 gap-1">
        {weekDays(monday).map((day) => {
          const key = toDateKey(day)
          const items = daily.filter((i) => i.due_date === key)
          const done = items.filter((i) => i.status === 'approved').length
          const isToday = isSameDay(day, today)
          const selected = key === selectedDay
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedDay(key)}
              aria-pressed={selected}
              className={`flex flex-col items-center rounded-2xl py-2 ${
                selected ? 'bg-teal-700 text-white' : isToday ? 'bg-teal-100 text-teal-900' : 'bg-white text-slate-700'
              }`}
            >
              <span className="text-xs font-semibold uppercase">{format(day, 'EEE', { locale: sv }).slice(0, 3)}</span>
              <span className="text-lg font-bold">{format(day, 'd')}</span>
              <span className="h-4 text-xs">{items.length > 0 ? `${done}/${items.length}` : ''}</span>
            </button>
          )
        })}
      </nav>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-slate-900 first-letter:uppercase">
          {selectedDay === todayKey ? 'I dag' : format(new Date(`${selectedDay}T12:00`), 'EEEE d MMMM', { locale: sv })}
        </h2>
        {dayItems.length === 0 && <p className="rounded-2xl bg-white p-4 text-slate-500">Inga uppgifter den här dagen.</p>}
        {dayItems.map((instance) => (
          <KidTaskCard key={instance.id} instance={instance} open={instance.due_date === todayKey} todayKey={todayKey} />
        ))}
      </section>

      {weekly.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Veckans uppdrag</h2>
            <p className="text-sm text-slate-500">Klart senast söndag</p>
          </div>
          {weekly.map((instance) => (
            <KidTaskCard key={instance.id} instance={instance} open todayKey={todayKey} />
          ))}
        </section>
      )}

      <KidFooter />
    </main>
  )
}

function KidTaskCard({
  instance,
  open,
  todayKey,
}: {
  instance: TaskInstanceWithTask
  open: boolean
  todayKey: string
}) {
  const complete = useCompleteTask()
  const undo = useUndoComplete()
  const busy = complete.isPending || undo.isPending
  const { task, status } = instance

  return (
    <div
      className={`flex items-center gap-3 rounded-3xl p-4 shadow-sm ${
        status === 'approved' ? 'bg-amber-50' : status === 'pending' ? 'bg-teal-50' : 'bg-white'
      }`}
    >
      <span className="text-4xl" aria-hidden>
        {task.emoji ?? '⭐'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold text-slate-900">{task.title}</p>
        <p className="text-sm text-slate-500">
          {task.points} poäng
          {status === 'todo' && open && instance.rejected_count > 0 && ' · försök igen!'}
        </p>
        <ErrorText>{(complete.error || undo.error) && errorMessage(complete.error ?? undo.error)}</ErrorText>
      </div>

      {status === 'todo' && open && (
        <button
          type="button"
          onClick={() => complete.mutate(instance.id)}
          disabled={busy}
          className="min-h-14 min-w-24 rounded-2xl bg-teal-700 px-4 text-lg font-bold text-white active:scale-95 disabled:opacity-50"
        >
          Klar! ✓
        </button>
      )}
      {status === 'todo' && !open && (
        <span className="text-sm text-slate-400">{instance.due_date < todayKey ? 'Inte gjord' : 'Senare'}</span>
      )}
      {status === 'pending' && (
        <div className="flex flex-col items-end gap-1 text-right">
          <span className="text-sm font-medium text-teal-800">Väntar på mamma/pappa ⏳</span>
          {open && (
            <button type="button" onClick={() => undo.mutate(instance.id)} disabled={busy} className="text-sm text-slate-500 underline">
              Ångra
            </button>
          )}
        </div>
      )}
      {status === 'approved' && <span className="text-lg font-bold text-amber-600">Godkänd ⭐</span>}
    </div>
  )
}

/** If a parent has revoked this kids' device, sign out when the page opens. */
function useSignOutIfDeviceRevoked() {
  const { kidDevice, setKidDevice } = useAuth()
  useEffect(() => {
    if (!kidDevice) return
    fetchKidProfiles(kidDevice.token).catch((error) => {
      if (error instanceof FunctionError && error.code === 'device_revoked') {
        setKidDevice(null)
        supabase.auth.signOut()
      }
    })
  }, [kidDevice, setKidDevice])
}

function KidFooter() {
  const { kidDevice, setAdultLogin } = useAuth()
  return (
    <footer className="mt-4 flex flex-col items-center gap-3">
      {kidDevice?.mode === 'shared' && (
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="min-h-12 rounded-2xl bg-white px-6 font-medium text-slate-800 shadow-sm"
        >
          Byt profil
        </button>
      )}
      {!kidDevice && (
        <button type="button" onClick={() => supabase.auth.signOut()} className="text-sm text-slate-500 underline">
          Logga ut
        </button>
      )}
      {kidDevice && (
        <button
          type="button"
          onClick={async () => {
            await supabase.auth.signOut()
            setAdultLogin(true)
          }}
          className="text-sm text-slate-400 underline"
        >
          Vuxen? Logga in här
        </button>
      )}
    </footer>
  )
}
