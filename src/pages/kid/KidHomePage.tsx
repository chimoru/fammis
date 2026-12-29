import { format, isSameDay } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/authContext.ts'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import TaskIcon from '../../components/TaskIcon.tsx'
import { SnowCap } from '../../components/kid/christmas.tsx'
import AdultGate from '../../components/kid/AdultGate.tsx'
import DayPartIcon from '../../components/kid/DayPartIcon.tsx'
import KidCelebration from '../../components/kid/KidCelebration.tsx'
import { CheckIcon, HourglassIcon } from '../../components/kid/KidIcons.tsx'
import KidMain from '../../components/kid/KidMain.tsx'
import KidSuperCard from '../../components/kid/KidSuperCard.tsx'
import StarIcon from '../../components/kid/StarIcon.tsx'
import StarJar from '../../components/kid/StarJar.tsx'
import { ErrorText, FullScreenLoader } from '../../components/ui.tsx'
import { formatKr, useAllowanceSettings } from '../../data/allowance.ts'
import { byDayPart } from '../../data/dayParts.ts'
import { fetchKidProfiles } from '../../data/kids.ts'
import { superWeeks, type SuperWeek } from '../../data/superTasks.ts'
import { pendingPoints, useCompleteTask, useUndoComplete, useWeekInstances } from '../../data/tasks.ts'
import type { MemberWithHousehold, TaskInstanceWithTask } from '../../data/types.ts'
import { playCoinSound } from '../../lib/coinSound.ts'
import { errorMessage } from '../../lib/errors.ts'
import { FunctionError } from '../../lib/functions.ts'
import { signOut } from '../../lib/supabase.ts'
import { useTodayKey } from '../../lib/useToday.ts'
import { fromDateKey, mondayOf, toDateKey, weekDays, weekNumber } from '../../lib/week.ts'
import KidAvatarPicker from './KidAvatarPicker.tsx'

const TILE_COLORS = ['#FFE08A', '#CDEBFF', '#FFD3E0', '#D6F5E0', '#E4DAFF', '#FFE0C2']

// The child's page ("Stjärnjakten"): this week's tasks, "Veckans uppdrag" and
// the allowance as a jar of stars. Points are called stars here.
export default function KidHomePage({ me }: { me: MemberWithHousehold }) {
  const todayKey = useTodayKey()
  const today = fromDateKey(todayKey)
  const monday = mondayOf(today)
  const weekStart = toDateKey(monday)
  // A tapped day only counts on the day it was tapped: a new day always opens on today.
  const [picked, setPicked] = useState({ day: todayKey, on: todayKey })
  const selectedDay = picked.on === todayKey ? picked.day : todayKey
  const [picking, setPicking] = useState(false)
  // Refresh every 30 s so approvals from a parent show up by themselves.
  const { data: instances, isLoading, error } = useWeekInstances(weekStart, me.id, 30_000)
  const { data: settingsMap } = useAllowanceSettings()
  const settings = settingsMap?.get(me.id)
  useSignOutIfDeviceRevoked()
  const theme = me.household.kid_theme
  const christmas = theme === 'christmas'

  const celebrationKey = `fammis.celebrated.${me.id}.${weekStart}`
  // Kept per week, because the page can stay open into the next one.
  const [closedCelebration, setClosedCelebration] = useState<string | null>(null)
  const celebrated = closedCelebration === celebrationKey || localStorage.getItem(celebrationKey) === '1'

  if (picking) return <KidAvatarPicker me={me} onDone={() => setPicking(false)} />
  if (isLoading) return <FullScreenLoader />

  const supers = superWeeks(instances ?? [], todayKey)
  const daily = instances?.filter((i) => i.task.recurrence !== 'weekly' && !i.task.is_super) ?? []
  const weekly = instances?.filter((i) => i.task.recurrence === 'weekly') ?? []
  const approved = instances?.reduce((sum, i) => sum + (i.status === 'approved' ? (i.points_awarded ?? 0) : 0), 0) ?? 0
  const pending = pendingPoints(instances ?? [])
  const goal = settings?.active ? settings.points_goal : null
  const reached = goal !== null && approved >= goal
  const dayItems = daily.filter((i) => i.due_date === selectedDay)
  // A super task is in its section on the days it has a part, and below them on other days.
  const daySupers = supers.filter((week) => week.parts.some((p) => p.due_date === selectedDay))
  const otherSupers = supers.filter((week) => !daySupers.includes(week))
  const dayParts = byDayPart<SuperWeek | TaskInstanceWithTask>([...daySupers, ...dayItems], (item) => item.task.day_part)

  const superCard = (week: SuperWeek) => (
    <KidSuperCard key={week.task.id} week={week} todayKey={todayKey} open={selectedDay === todayKey} snow={christmas} />
  )

  if (reached && !celebrated && settings) {
    return (
      <KidCelebration
        points={approved}
        goal={settings.points_goal}
        amount={formatKr(settings.weekly_amount)}
        theme={theme}
        onClose={() => {
          localStorage.setItem(celebrationKey, '1')
          setClosedCelebration(celebrationKey)
        }}
      />
    )
  }

  return (
    <KidMain theme={theme}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 pb-10 sm:p-8">
        <header className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setPicking(true)}
            aria-label="Byt din bild"
            className="relative shrink-0 rounded-full shadow-[0_6px_0_rgb(31_42_68/0.18)]"
          >
            <MemberAvatar member={me} size={88} border />
            <span className="absolute -right-1 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-kid-ink bg-white">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1F2A44" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 20l4-1 11-11-3-3L5 16z" />
              </svg>
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-4xl font-bold sm:text-5xl">Hej {me.display_name}!</h1>
            <p className="flex flex-wrap items-center gap-2 text-lg font-medium text-kid-muted sm:text-xl">
              <span className="first-letter:uppercase">{format(today, 'EEEE d MMMM', { locale: sv })}</span>
              <span className="rounded-full bg-kid-sky px-3 text-base font-semibold text-white">Vecka {weekNumber(monday)}</span>
            </p>
          </div>
        </header>

        <section aria-label="Veckans stjärnburk" className="kid-sticker relative flex items-center gap-5 rounded-[36px] bg-white p-5 sm:gap-8 sm:p-7">
          {christmas && <SnowCap />}
          <div className="w-24 shrink-0 sm:w-44">
            <StarJar approved={approved} pending={pending} goal={goal ?? Math.max(approved + pending, 1)} christmas={christmas} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-5xl leading-none font-bold sm:text-7xl">{approved}</span>
              <span className="text-xl font-semibold text-kid-muted sm:text-3xl">
                {goal === null ? 'stjärnor den här veckan' : reached ? 'stjärnor!' : `av ${goal} stjärnor`}
              </span>
            </p>
            {pending > 0 && (
              <span className="flex items-center gap-2 self-start rounded-full border-[3px] border-dashed border-[#C98A00] bg-kid-sun-light px-4 py-1 text-lg font-semibold text-[#6B4A00] sm:text-xl">
                <StarIcon size={20} fill="#FFC53D" outline={false} />+{pending} på väg in
              </span>
            )}
            {settings?.active && (
              <p className="flex items-center gap-3 rounded-2xl bg-kid-mint px-3 py-2.5 text-lg leading-snug font-semibold text-[#145C33] sm:px-4 sm:py-3 sm:text-2xl">
                <ChestIcon />
                {reached ? `Burken är full! ${formatKr(settings.weekly_amount)}` : `${formatKr(settings.weekly_amount)} när burken är full!`}
              </p>
            )}
          </div>
        </section>

        <nav aria-label="Veckans dagar" className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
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
                onClick={() => setPicked({ day: key, on: todayKey })}
                aria-pressed={selected}
                aria-label={`${format(day, 'EEEE', { locale: sv })}${isToday ? ', i dag' : ''}`}
                className={`flex flex-col items-center rounded-3xl border-4 py-2 sm:py-3 ${
                  selected
                    ? 'border-kid-ink bg-kid-sky text-white shadow-[0_5px_0_#1F2A44]'
                    : isToday
                      ? 'border-kid-ink bg-[#CDEBFF] text-kid-ink'
                      : 'border-[#D9DEEA] bg-white text-kid-muted'
                }`}
              >
                <span className="text-sm font-semibold uppercase sm:text-base">{format(day, 'EEE', { locale: sv }).slice(0, 3)}</span>
                <span className="text-2xl leading-tight font-bold sm:text-3xl">{format(day, 'd')}</span>
                <span className="h-5 text-xs font-semibold sm:text-sm">
                  {items.length > 0 && done === items.length ? '⭐' : items.length > 0 ? `${done}/${items.length}` : ''}
                </span>
              </button>
            )
          })}
        </nav>

        <ErrorText>{error && errorMessage(error)}</ErrorText>

        <section className="flex flex-col gap-4">
          <h2 className="text-3xl font-bold first-letter:uppercase sm:text-4xl">
            {selectedDay === todayKey ? 'I dag' : format(new Date(`${selectedDay}T12:00`), 'EEEE d MMMM', { locale: sv })}
          </h2>
          {dayParts.length === 0 && (
            <p className="rounded-3xl border-4 border-dashed border-[#D9DEEA] bg-white p-5 text-xl text-kid-muted">Inga uppgifter den här dagen.</p>
          )}
          {dayParts.map((part) => (
            <section key={part.key} className="flex flex-col gap-4 not-last:mb-3">
              <h3 className="flex items-center gap-2.5 text-2xl font-bold sm:text-3xl">
                <DayPartIcon part={part.key} />
                {part.label}
              </h3>
              {part.items.map((item) => {
                if ('parts' in item) return superCard(item)
                const i = dayItems.indexOf(item)
                return (
                  <KidTaskCard key={item.id} instance={item} open={item.due_date === todayKey} todayKey={todayKey} tile={TILE_COLORS[i % TILE_COLORS.length]} snow={christmas} flipSnow={i % 2 === 0} />
                )
              })}
            </section>
          ))}
        </section>

        {otherSupers.map(superCard)}

        {weekly.length > 0 && (
          <section className="kid-sticker relative flex flex-col gap-4 rounded-[36px] bg-kid-lilac p-5 sm:p-6">
            {christmas && <SnowCap />}
            <div className="flex flex-wrap items-center gap-3">
              <FlagIcon />
              <h2 className="flex-1 text-3xl font-bold">Veckans uppdrag</h2>
              <span className="rounded-full bg-kid-purple px-4 py-1 text-base font-semibold text-white">Klart senast söndag</span>
            </div>
            {weekly.map((instance) => (
              <KidTaskCard key={instance.id} instance={instance} open todayKey={todayKey} tile="#E4DAFF" />
            ))}
          </section>
        )}

        <KidFooter />
      </div>
    </KidMain>
  )
}

function KidTaskCard({
  instance,
  open,
  todayKey,
  tile,
  snow = false,
  flipSnow = false,
}: {
  instance: TaskInstanceWithTask
  open: boolean
  todayKey: string
  tile: string
  /** Christmas theme: snow on the card's top edge. */
  snow?: boolean
  flipSnow?: boolean
}) {
  const complete = useCompleteTask()
  const undo = useUndoComplete()
  const busy = complete.isPending || undo.isPending
  const { task, status } = instance
  // The Klar! button and the waiting label get a row of their own on phones;
  // the stamp and the 'Senare' label stay next to the title.
  const wide = (status === 'todo' && open) || status === 'pending'

  return (
    <div
      className={`kid-sticker relative flex flex-wrap items-center gap-3 rounded-[30px] p-4 sm:flex-nowrap sm:gap-5 sm:p-5 ${
        status === 'approved' ? 'bg-[#FFF7D6]' : status === 'pending' ? 'bg-[#FFFDF3]' : 'bg-white'
      }`}
    >
      {snow && <SnowCap flip={flipSnow} />}
      <span
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-4 border-kid-ink sm:h-20 sm:w-20 sm:rounded-3xl"
        style={{ backgroundColor: tile }}
        aria-hidden
      >
        <TaskIcon emoji={task.emoji} className="h-10 w-10 sm:h-14 sm:w-14" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[22px] leading-tight font-semibold sm:text-3xl">{task.title}</span>
        <span className="flex items-center gap-1.5 text-lg font-semibold text-[#8A5A00]">
          <StarIcon size={20} />
          {task.points} {task.points === 1 ? 'stjärna' : 'stjärnor'}
        </span>
        {status === 'todo' && open && instance.rejected_count > 0 && (
          <span className="self-start rounded-full bg-kid-berry-light px-3 text-base font-semibold text-kid-berry">Försök igen!</span>
        )}
        <ErrorText>{(complete.error || undo.error) && errorMessage(complete.error ?? undo.error)}</ErrorText>
      </div>

      <div className={wide ? 'flex w-full justify-end sm:w-auto' : 'flex shrink-0 justify-end'}>
        {status === 'todo' && open && (
          <button
            type="button"
            onClick={() => {
              playCoinSound()
              complete.mutate(instance.id)
            }}
            disabled={busy}
            className="kid-press flex min-h-16 w-full items-center justify-center gap-2 rounded-3xl border-4 border-kid-ink bg-kid-grass px-6 text-3xl font-bold text-white disabled:opacity-60 sm:min-h-20 sm:w-auto"
          >
            <CheckIcon />
            Klar!
          </button>
        )}
        {status === 'todo' && !open && (
          <span className="text-lg font-semibold text-kid-muted">{instance.due_date < todayKey ? 'Inte gjord' : 'Senare'}</span>
        )}
        {status === 'pending' && (
          <div className="flex w-full flex-col items-stretch gap-1 sm:w-auto sm:items-end">
            <span className="kid-pop flex items-center gap-2 rounded-2xl border-[3px] border-[#C98A00] bg-kid-sun-light px-4 py-2 text-lg font-semibold text-[#6B4A00]">
              <HourglassIcon />
              Väntar på mamma/pappa
            </span>
            {open && (
              <button type="button" onClick={() => undo.mutate(instance.id)} disabled={busy} className="min-h-11 self-end px-2 text-lg font-semibold text-kid-muted underline">
                Ångra
              </button>
            )}
          </div>
        )}
        {status === 'approved' && (
          <span className="kid-pop flex h-20 w-20 -rotate-6 flex-col items-center justify-center rounded-full border-[5px] border-kid-ink bg-kid-sun text-center shadow-[0_6px_0_rgb(31_42_68/0.18)] sm:h-24 sm:w-24">
            <StarIcon size={28} fill="#FFFFFF" />
            <span className="text-xs leading-tight font-bold sm:text-sm">Bra jobbat!</span>
          </span>
        )}
      </div>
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
        signOut()
      }
    })
  }, [kidDevice, setKidDevice])
}

function KidFooter() {
  const { kidDevice, setAdultLogin } = useAuth()
  return (
    <footer className="mt-2 flex flex-col items-center gap-3">
      {kidDevice?.mode === 'shared' && (
        <button
          type="button"
          onClick={() => signOut()}
          className="kid-press flex min-h-14 items-center gap-2 rounded-2xl border-4 border-kid-ink bg-white px-6 text-xl font-semibold"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17 2l4 4-4 4" />
            <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
            <path d="M7 22l-4-4 4-4" />
            <path d="M21 13v1a4 4 0 0 1-4 4H3" />
          </svg>
          Byt profil
        </button>
      )}
      <AdultGate
        onPass={async () => {
          // Only this device: the child stays signed in on others.
          await signOut()
          // Without a registered kids' device, signing out already shows the login page.
          if (kidDevice) setAdultLogin(true)
        }}
      />
    </footer>
  )
}

function FlagIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#5B2FC9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 22V3" />
      <path d="M5 4h11l-2 4 2 4H5" fill="#B79CFF" />
    </svg>
  )
}

function ChestIcon() {
  return (
    <svg width="48" height="42" viewBox="0 0 56 48" className="shrink-0" aria-hidden="true">
      <rect x="4" y="18" width="48" height="26" rx="5" fill="#C9731F" stroke="#1F2A44" strokeWidth="4" />
      <path d="M4 22a24 14 0 0 1 48 0" fill="#E08A2E" stroke="#1F2A44" strokeWidth="4" />
      <rect x="23" y="20" width="10" height="12" rx="3" fill="#FFC53D" stroke="#1F2A44" strokeWidth="3" />
    </svg>
  )
}
