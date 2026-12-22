import { Link } from 'react-router'
import { Card } from '../components/ui.tsx'

export default function NotFoundPage() {
  return (
    <Card className="flex flex-col items-center gap-4 py-10 text-center p-4">
      <h1 className="text-2xl font-bold tracking-tight">Sidan finns inte</h1>
      <Link to="/" className="flex min-h-12 items-center rounded-2xl bg-sage px-5 font-semibold text-white">
        Till startsidan
      </Link>
    </Card>
  )
}
