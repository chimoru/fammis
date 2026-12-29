import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'
import { appVersion } from '../lib/version.ts'
import Icon, { type IconName } from './Icon.tsx'

// Small shared building blocks for the parents' screens.

type ButtonVariant = 'primary' | 'soft' | 'secondary' | 'danger'

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-sage text-white hover:bg-sage-dark',
  soft: 'bg-sage-soft text-sage',
  secondary: 'bg-sand text-ink',
  danger: 'text-danger hover:bg-danger-soft',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 py-2 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  )
}

export function TextField({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-ink">
      {label}
      <input className="field w-full" {...props} />
    </label>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
      {children}
    </p>
  )
}

export function SuccessText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="status" className="rounded-xl bg-sage-soft px-3 py-2 text-sm text-sage-dark">
      {children}
    </p>
  )
}

export function Card({ children, className = 'p-4' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl bg-white shadow-card ${className}`}>{children}</section>
}

/** Yellow box for something that waits for the parent. */
export function Notice({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-sun-soft p-4 text-ink ${className}`}>{children}</div>
}

/** Heading above a card, with an optional link on the right. */
/** A small heading between the rows of a list card. */
export function ListHeading({ children }: { children: ReactNode }) {
  return <h3 className="bg-sand px-4 py-1.5 text-sm font-semibold text-muted">{children}</h3>
}

export function SectionTitle({ children, to, linkText }: { children: ReactNode; to?: string; linkText?: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h2 className="text-lg font-bold tracking-tight text-ink">{children}</h2>
      {to && (
        <Link to={to} className="flex min-h-11 shrink-0 items-center text-[15px] font-semibold text-sage">
          {linkText}
        </Link>
      )}
    </div>
  )
}

/** Icon on a soft green square, used in lists. */
export function IconTile({ name }: { name: IconName }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sage-soft text-sage">
      <Icon name={name} />
    </span>
  )
}

/** On/off switch for settings. */
export function Switch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string
  checked: boolean
  onChange: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className="flex min-h-11 shrink-0 items-center disabled:opacity-50"
    >
      <span className={`flex h-8 w-13.5 rounded-full p-0.75 transition ${checked ? 'justify-end bg-sage' : 'bg-line-strong'}`}>
        <span className="h-6.5 w-6.5 rounded-full bg-white shadow-card" />
      </span>
    </button>
  )
}

/** Centred message with an icon for lists without content. */
export function EmptyState({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center text-muted">
      <IconTile name={icon} />
      <div>{children}</div>
    </Card>
  )
}

export function FullScreenLoader() {
  return (
    <div className="flex min-h-page items-center justify-center" aria-label="Laddar">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-sage border-t-transparent" />
    </div>
  )
}

/** Centered single-column screen used for login and setup steps. */
export function AuthScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="relative mx-auto flex min-h-page max-w-sm flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="mx-auto h-20 w-20 rounded-3xl shadow-card" />
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink">{title}</h1>
      </div>
      {children}
      <p className="absolute right-6 bottom-2 text-xs text-muted">{appVersion}</p>
    </main>
  )
}
