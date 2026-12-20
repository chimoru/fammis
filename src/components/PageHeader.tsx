import type { ReactNode } from 'react'
import { Link } from 'react-router'

export default function PageHeader({
  title,
  backTo,
  children,
}: {
  title: string
  backTo?: string
  children?: ReactNode
}) {
  return (
    <header className="mb-4 flex items-center gap-2">
      {backTo && (
        <Link to={backTo} className="-ml-2 px-2 py-1 text-2xl text-teal-700" aria-label="Tillbaka">
          ‹
        </Link>
      )}
      <h1 className="flex-1 text-2xl font-bold text-slate-900">{title}</h1>
      {children}
    </header>
  )
}
