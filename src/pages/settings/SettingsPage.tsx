import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext.ts'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { useMe } from '../../data/members.ts'
import { supabase } from '../../lib/supabase.ts'

export default function SettingsPage() {
  const { session } = useAuth()
  const { data: me } = useMe()

  return (
    <>
      <PageHeader title="Inställningar" />
      <div className="flex flex-col gap-4">
        <Card className="p-0">
          <Link
            to="/installningar/familj"
            className="flex min-h-14 items-center gap-3 px-4 py-3 text-slate-900"
          >
            <span className="text-2xl" aria-hidden>
              👨‍👩‍👧‍👦
            </span>
            <span className="flex-1">
              <span className="block font-medium">Familj</span>
              <span className="block text-sm text-slate-500">{me?.household.name}</span>
            </span>
            <span className="text-slate-400" aria-hidden>
              ›
            </span>
          </Link>
        </Card>

        <Card>
          <p className="text-sm text-slate-500">Inloggad som</p>
          <p className="mb-3 font-medium break-all text-slate-900">{session?.user.email}</p>
          <Button variant="secondary" className="w-full" onClick={() => supabase.auth.signOut()}>
            Logga ut
          </Button>
        </Card>
      </div>
    </>
  )
}
