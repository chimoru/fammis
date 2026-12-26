import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Icon from './Icon.tsx'

// Page title that stays at the top while the page scrolls. `pinned` is shown below
// the title and stays there too (search field, week picker and so on).
export default function PageHeader({
  title,
  subtitle,
  backTo,
  pinned,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  backTo?: string
  pinned?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="page-top sticky top-0 z-30 -mx-5 flex flex-col gap-4 px-5 pb-4">
      <div className="flex min-h-12 items-center gap-3">
        {backTo && (
          <Link to={backTo} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-ink shadow-card" aria-label="Tillbaka">
            <Icon name="chevronLeft" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          {subtitle && <p className="text-[15px] text-muted first-letter:uppercase">{subtitle}</p>}
          <h1 className={`leading-tight font-bold tracking-tight break-words text-ink ${backTo ? 'text-2xl' : 'text-3xl'}`}>{title}</h1>
        </div>
        {children}
      </div>
      {pinned}
    </header>
  )
}
