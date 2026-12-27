import { useEffect } from 'react'
import type { KidTheme } from '../../data/types.ts'
import { startVictorySound } from '../../lib/victorySound.ts'
import { LightString, Snowfall } from './christmas.tsx'
import { STAR_PATH } from './StarIcon.tsx'
import { KID_SKY, useKidBackground } from './useKidBackground.ts'

// Shown once per week when the jar is full (the allowance goal is reached).
export default function KidCelebration({
  points,
  goal,
  amount,
  theme,
  onClose,
}: {
  points: number
  goal: number
  amount: string
  theme: KidTheme | null
  onClose: () => void
}) {
  useKidBackground(KID_SKY)
  useEffect(() => startVictorySound(), [])
  return (
    <main className="relative flex min-h-page items-center justify-center overflow-hidden bg-kid-sky p-5 font-kid text-kid-ink">
      <Confetti />
      {theme === 'christmas' && (
        <>
          <div className="absolute inset-x-0 top-0">
            <LightString />
          </div>
          <Snowfall />
        </>
      )}
      <div className="relative flex w-full max-w-2xl flex-col items-center gap-4 rounded-[48px] border-[6px] border-kid-ink bg-kid-cream p-6 text-center sm:gap-5 shadow-[0_12px_0_rgb(15_25_60/0.35)] sm:p-12">
        <svg className="kid-bounce h-auto w-32 sm:w-48" viewBox="0 0 180 260" role="img" aria-label="Stjärnburken är full">
          <rect x="22" y="58" width="136" height="186" rx="34" fill="#FFC53D" />
          <path transform="translate(40 190) scale(1.6)" d={STAR_PATH} fill="#FFF3C4" />
          <path transform="translate(96 150) scale(1.4)" d={STAR_PATH} fill="#FFF3C4" />
          <path transform="translate(50 100) scale(1.2)" d={STAR_PATH} fill="#FFF3C4" />
          <rect x="40" y="80" width="12" height="120" rx="6" fill="#FFFFFF" opacity=".7" />
          <rect x="22" y="58" width="136" height="186" rx="34" fill="none" stroke="#1F2A44" strokeWidth="6" />
          <path transform="translate(54 0) scale(3)" d={STAR_PATH} fill="#FFC53D" stroke="#1F2A44" strokeWidth="1.6" />
        </svg>
        <h1 className="text-4xl leading-tight font-bold sm:text-6xl">Du klarade veckan!</h1>
        <p className="text-xl font-semibold text-kid-muted sm:text-2xl">
          Stjärnburken är full: {points} av {goal} stjärnor
        </p>
        <p className="flex items-center gap-4 rounded-[32px] border-[5px] border-kid-ink bg-kid-mint px-6 py-3 text-4xl font-bold text-[#145C33] sm:px-8 sm:py-4 sm:text-5xl">
          <svg width="60" height="60" viewBox="0 0 72 72" aria-hidden="true">
            <circle cx="36" cy="36" r="30" fill="#FFC53D" stroke="#1F2A44" strokeWidth="5" />
            <circle cx="36" cy="36" r="19" fill="none" stroke="#C98A00" strokeWidth="4" />
          </svg>
          {amount}
        </p>
        <p className="max-w-md text-xl font-medium text-kid-muted">Mamma eller pappa ger dig veckopengen när veckan är slut.</p>
        <button
          type="button"
          onClick={onClose}
          className="kid-press min-h-20 min-w-64 rounded-[28px] border-[5px] border-kid-ink bg-[#D6336C] px-8 text-4xl font-bold text-white"
        >
          Hurra!
        </button>
      </div>
    </main>
  )
}

const PIECES = [
  ['10%', '8%', '#FFC53D', 25], ['85%', '6%', '#FF5C8A', -30], ['22%', '22%', '#3DBE6E', 0], ['78%', '20%', '#FFE7A3', 15],
  ['6%', '48%', '#FF8A3D', 40], ['92%', '44%', '#B79CFF', -20], ['12%', '80%', '#FF5C8A', 10], ['88%', '78%', '#3DBE6E', -15],
  ['28%', '92%', '#B79CFF', -35], ['70%', '94%', '#FFC53D', 30],
] as const

function Confetti() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {PIECES.map(([left, top, color, rotate], i) => (
        <span
          key={i}
          className="absolute h-4 w-7 rounded-md"
          style={{ left, top, backgroundColor: color, transform: `rotate(${rotate}deg)` }}
        />
      ))}
    </div>
  )
}
