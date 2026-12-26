import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router'
import { usePendingInstances } from '../data/tasks.ts'
import { setBadge } from '../lib/push.ts'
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

  // A new page opens from the top; otherwise it would keep the previous page's scroll
  // position. When the user swipes back, the browser restores the position itself, which is
  // right for lists, but a recipe always starts from the top.
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const shownPath = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    const isRecipe = pathname.startsWith('/recept/')
    // Remembered by the browser for this entry in the history only.
    window.history.scrollRestoration = isRecipe ? 'manual' : 'auto'
    if (isRecipe || navigationType !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigationType])

  return (
    <ParentShell pendingCount={pendingCount}>
      <Outlet />
    </ParentShell>
  )
}

/** The page area and the tab bar. Fetches nothing, so it also works while the app starts. */
export function ParentShell({ pendingCount, children }: { pendingCount: number; children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <div className="min-h-page bg-paper">
      <main className="mx-auto max-w-2xl px-5 pt-5 pb-22">
        {children}
      </main>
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
                  // Already on this page: scroll to the top and keep the page as it is
                  // (the chosen week, for example).
                  if (pathname !== tab.to) return
                  event.preventDefault()
                  window.scrollTo({ top: 0, behavior: 'smooth' })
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
