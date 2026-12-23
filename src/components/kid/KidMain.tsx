import type { ReactNode } from 'react'
import type { KidTheme } from '../../data/types.ts'
import { LightString, Snowfall, SnowGround } from './christmas.tsx'
import { KID_CREAM, KID_WINTER, useKidBackground } from './useKidBackground.ts'

/** Page frame for the kids' screens: background and the seasonal theme, if one is on. */
export default function KidMain({ theme, children }: { theme: KidTheme | null; children: ReactNode }) {
  const christmas = theme === 'christmas'
  useKidBackground(christmas ? KID_WINTER : KID_CREAM)
  return (
    <main className={`relative isolate flex min-h-page flex-col font-kid text-kid-ink ${christmas ? 'bg-kid-winter' : 'bg-kid-cream'}`}>
      {christmas && <LightString />}
      {children}
      {christmas && (
        <>
          <SnowGround />
          <Snowfall />
        </>
      )}
    </main>
  )
}
