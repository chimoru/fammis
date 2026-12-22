import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Icon from './Icon.tsx'

export default function PageHeader({
  title,
  subtitle,
  backTo,
  children,
}: {
  title: string
  subtitle?: string
  backTo?: string
  children?: ReactNode
}) {
  return (
    <header className="mb-4 flex min-h-12 items-center gap-3">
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
    </header>
  )
}
