import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext.ts'
import NotificationsCard from '../../components/NotificationsCard.tsx'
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
        <Card className="divide-y divide-slate-100 p-0">
          <SettingsLink to="/installningar/familj" icon="👨‍👩‍👧‍👦" title="Familj" subtitle={me?.household.name} />
          <SettingsLink
            to="/installningar/barnens-enhet"
            icon="📱"
            title="Barnens enhet"
            subtitle="Ett barns enhet eller delad enhet med PIN-kod"
          />
          <SettingsLink to="/installera" icon="📲" title="Installera appen" subtitle="Lägg Fammis på hemskärmen" />
          <SettingsLink
            to="/installningar/basvaror"
            icon="🧂"
            title="Basvaror"
            subtitle="Sådant ni brukar ha hemma"
          />
        </Card>

        <NotificationsCard />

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

function SettingsLink({
  to,
  icon,
  title,
  subtitle,
}: {
  to: string
  icon: string
  title: string
  subtitle?: string
}) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-3 text-slate-900">
      <span className="text-2xl" aria-hidden>
        {icon}
      </span>
      <span className="flex-1">
        <span className="block font-medium">{title}</span>
        {subtitle && <span className="block text-sm text-slate-500">{subtitle}</span>}
      </span>
      <span className="text-slate-400" aria-hidden>
        ›
      </span>
    </Link>
  )
}
