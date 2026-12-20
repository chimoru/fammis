import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Sidan finns inte</h1>
      <Link to="/" className="rounded-lg bg-teal-700 px-4 py-2 text-white">
        Till startsidan
      </Link>
    </main>
  )
}
