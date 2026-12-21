import { useEffect } from 'react'
import { NavLink, Outlet } from 'react-router'
import { usePendingInstances } from '../data/tasks.ts'
import { setBadge } from '../lib/push.ts'

const tabs = [
  { to: '/', label: 'Hem', icon: '🏠', end: true },
  { to: '/recept', label: 'Recept', icon: '📖' },
  { to: '/veckoplan', label: 'Veckoplan', icon: '📅' },
  { to: '/inkop', label: 'Inköp', icon: '🛒' },
  { to: '/uppgifter', label: 'Uppgifter', icon: '⭐' },
  { to: '/installningar', label: 'Inställningar', icon: '⚙️' },
]

// Layout for parents: page content plus a tab bar at the bottom.
export default function ParentLayout() {
  // Keep the app icon badge = tasks waiting for review (on open and after review).
  const { data: pending } = usePendingInstances()
  const pendingCount = pending?.length ?? 0
  useEffect(() => {
    if (pending) setBadge(pendingCount)
  }, [pending, pendingCount])

  return (
    <div className="min-h-screen bg-slate-100">
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-28">
        <Outlet />
      </main>
      <nav
        aria-label="Huvudmeny"
        className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-6">
          {tabs.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] leading-tight sm:text-xs ${
                    isActive ? 'font-semibold text-teal-700' : 'text-slate-500'
                  }`
                }
              >
                <span className="text-xl" aria-hidden>
                  {tab.icon}
                </span>
                <span className="relative max-w-full truncate">
                  {tab.label}
                  {tab.to === '/uppgifter' && pendingCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{pendingCount}</span>
                  )}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
