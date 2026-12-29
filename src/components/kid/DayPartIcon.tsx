import type { ReactNode } from 'react'
import type { DayPart } from '../../data/types.ts'

const INK = '#1F2A44'

const DRAWINGS: Record<DayPart, ReactNode> = {
  // The sun on its way up.
  morning: (
    <>
      <path d="M12 25a8 8 0 0 1 16 0z" fill="#FFC53D" />
      <path d="M20 7v5M7.5 12.5l3.5 3.5M32.5 12.5L29 16M4 25h32M10 32h20" />
    </>
  ),
  day: (
    <>
      <circle cx="20" cy="20" r="7.5" fill="#FFC53D" />
      <path d="M20 4v4M20 32v4M4 20h4M32 20h4M8.7 8.7l2.8 2.8M28.5 28.5l2.8 2.8M8.7 31.3l2.8-2.8M28.5 11.5l2.8-2.8" />
    </>
  ),
  // A school bag.
  after_school: (
    <>
      <path d="M15 9V7a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v2" />
      <path d="M8 18a9 9 0 0 1 9-9h6a9 9 0 0 1 9 9v14a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#FF8FAB" />
      <path d="M13 24h14v11H13z" fill="#FFD3E0" />
      <path d="M16 16h8M20 24v4" />
    </>
  ),
  evening: (
    <>
      <path d="M31 25A14 14 0 1 1 17 6a11 11 0 0 0 14 19z" fill="#B79CFF" />
      <path d="M29 7v6M26 10h6" />
    </>
  ),
}

/** The picture next to a section's name in the child's day. */
export default function DayPartIcon({ part }: { part: DayPart }) {
  return (
    <svg width="36" height="36" viewBox="0 0 40 40" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
      {DRAWINGS[part]}
    </svg>
  )
}
