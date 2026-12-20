import { format } from 'date-fns'
import { useState } from 'react'
import { sv } from 'date-fns/locale'

// Placeholder start page for phase 0. Replaced in later phases.
export default function HomePage() {
  const [today] = useState(() =>
    format(new Date(), "EEEE d MMMM, 'vecka' I", { locale: sv }),
  )

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="text-6xl" aria-hidden>
        🏡
      </div>
      <h1 className="text-3xl font-bold text-teal-700">Fammis</h1>
      <p className="text-slate-600">Familjens recept, veckoplan och uppgifter.</p>
      <p className="text-sm text-slate-400 first-letter:uppercase">{today}</p>
    </main>
  )
}
