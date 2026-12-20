import { format } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useState } from 'react'
import { Card } from '../components/ui.tsx'
import { useMe } from '../data/members.ts'

// Parent start page. Filled with dinner, plan and points in later phases.
export default function HomePage() {
  const { data: me } = useMe()
  const [today] = useState(() =>
    format(new Date(), "EEEE d MMMM, 'vecka' I", { locale: sv }),
  )

  return (
    <>
      <header className="mb-4">
        <p className="text-sm text-slate-500 first-letter:uppercase">{today}</p>
        <h1 className="text-2xl font-bold text-slate-900">Hej {me?.display_name}!</h1>
      </header>
      <Card className="text-slate-600">
        Här kommer dagens middag, veckans plan och barnens poäng att visas.
      </Card>
    </>
  )
}
