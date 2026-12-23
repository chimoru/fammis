import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { usePendingInstances } from '../data/tasks.ts'
import { setBadge } from '../lib/push.ts'
import { appVersion } from '../lib/version.ts'
import Icon, { type IconName } from './Icon.tsx'

// Settings has no tab: it is opened from the profile picture on the start page.
const tabs: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Hem', icon: 'home', end: true },
  { to: '/recept', label: 'Recept', icon: 'book' },
  { to: '/veckoplan', label: 'Veckoplan', icon: 'calendar' },
  { to: '/inkop', label: 'Inköp', icon: 'cart' },
  { to: '/uppgifter', label: 'Uppgifter', icon: 'star' },
]

// Layout for parents: page content plus a tab bar at the bottom.
export default function ParentLayout() {
  // Keep the app icon badge = tasks waiting for review (on open and after review).
  const { data: pending } = usePendingInstances()
  const pendingCount = pending?.length ?? 0
  useEffect(() => {
    if (pending) setBadge(pendingCount)
  }, [pending, pendingCount])

  const { pathname } = useLocation()

  return (
    <div className="relative min-h-page bg-paper">
      <main className="mx-auto max-w-2xl px-5 pt-5 pb-26">
        <Outlet />
      </main>
      {/* At the end of the page, just above the tab bar. */}
      <p className="pointer-events-none absolute inset-x-0 bottom-19 mx-auto max-w-2xl px-5 text-right text-xs text-muted">
        {appVersion}
      </p>
      <nav
        aria-label="Huvudmeny"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-5 px-1 pt-2 pb-1.5">
          {tabs.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                end={tab.end}
                onClick={(event) => {
                  if (pathname === tab.to) {
                    // Keep the open page as it is (the chosen week, for example).
                    event.preventDefault()
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  } else {
                    window.scrollTo(0, 0)
                  }
                }}
                className={({ isActive }) =>
                  `flex min-h-13 flex-col items-center gap-1 text-xs leading-tight ${
                    isActive ? 'font-bold text-sage' : 'font-medium text-muted'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`relative flex h-8 w-14 items-center justify-center rounded-full ${isActive ? 'bg-sage-soft' : ''}`}>
                      <Icon name={tab.icon} size={23} />
                      {tab.to === '/uppgifter' && pendingCount > 0 && (
                        <span className="absolute -top-1 right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sun px-1 text-xs font-bold text-ink">
                          {pendingCount}
                          <span className="sr-only"> att granska</span>
                        </span>
                      )}
                    </span>
                    {tab.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
