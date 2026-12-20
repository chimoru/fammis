import { Link } from 'react-router'
import { Card } from '../components/ui.tsx'

export default function NotFoundPage() {
  return (
    <Card className="flex flex-col items-center gap-4 py-10 text-center">
      <h1 className="text-2xl font-bold">Sidan finns inte</h1>
      <Link to="/" className="rounded-xl bg-teal-700 px-4 py-2 text-white">
        Till startsidan
      </Link>
    </Card>
  )
}
