import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext.ts'
import Icon, { type IconName } from '../../components/Icon.tsx'
import MemberAvatar from '../../components/MemberAvatar.tsx'
import NotificationsCard from '../../components/NotificationsCard.tsx'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText, IconTile } from '../../components/ui.tsx'
import { useMe, useMembers, useSetKidTheme } from '../../data/members.ts'
import type { KidTheme } from '../../data/types.ts'
import { errorMessage } from '../../lib/errors.ts'
import { signOut } from '../../lib/supabase.ts'
import { appVersion } from '../../lib/version.ts'

export default function SettingsPage() {
  const { session } = useAuth()
  const { data: me } = useMe()
  const { data: members = [] } = useMembers()

  return (
    <>
      <PageHeader title="Inställningar" backTo="/" />
      <div className="flex flex-col gap-3.5">
        <Link to="/installningar/familj" className="block rounded-3xl bg-white p-4.5 shadow-card">
          <span className="mb-4 flex items-center justify-between gap-3">
            <span>
              <span className="block text-lg font-bold tracking-tight">Familj</span>
              <span className="block text-sm text-muted">{me?.household.name}</span>
            </span>
            <Icon name="chevronRight" size={20} className="text-muted" />
          </span>
          <span className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6">
            {members.map((member) => (
              <span key={member.id} className="flex min-w-0 flex-col items-center gap-1.5">
                <MemberAvatar member={member} size={56} />
                <span className="max-w-full truncate text-[15px] font-medium">{member.display_name}</span>
              </span>
            ))}
          </span>
        </Link>

        <Card className="divide-y divide-line">
          <SettingsLink to="/installningar/barnens-enhet" icon="phone" title="Barnens enhet" subtitle="Egen enhet eller delad med PIN-kod" />
          <SettingsLink to="/installningar/basvaror" icon="jar" title="Basvaror" subtitle="Sådant ni brukar ha hemma" />
          <SettingsLink to="/installera" icon="download" title="Installera appen" subtitle="Lägg Fammis på hemskärmen" />
        </Card>

        <NotificationsCard />

        <KidThemeCard />

        <Card>
          <p className="text-sm text-muted">Inloggad som</p>
          <p className="mb-3 font-semibold break-all text-ink">{session?.user.email}</p>
          <Button variant="secondary" className="w-full" onClick={() => signOut()}>
            Logga ut
          </Button>
        </Card>

        <p className="text-center text-xs text-muted">{appVersion}</p>
      </div>
    </>
  )
}

/** Seasonal theme on the children's screens, for the whole household. */
function KidThemeCard() {
  const { data: me } = useMe()
  const setTheme = useSetKidTheme()
  if (!me) return null
  const theme = setTheme.isPending ? setTheme.variables.theme : me.household.kid_theme

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3.5">
        <IconTile name="snowflake" />
        <label htmlFor="kid-theme" className="min-w-0 flex-1 font-semibold">
          Tema för barnvy
        </label>
        <select
          id="kid-theme"
          className="field shrink-0"
          value={theme ?? ''}
          onChange={(e) => setTheme.mutate({ householdId: me.household_id, theme: (e.target.value || null) as KidTheme | null })}
          disabled={setTheme.isPending}
        >
          <option value="">Inget tema</option>
          <option value="christmas">Jul/vinter</option>
        </select>
      </div>
      <ErrorText>{setTheme.error && errorMessage(setTheme.error)}</ErrorText>
    </Card>
  )
}

function SettingsLink({ to, icon, title, subtitle }: { to: string; icon: IconName; title: string; subtitle: string }) {
  return (
    <Link to={to} className="flex items-center gap-3.5 px-4 py-3">
      <IconTile name={icon} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{subtitle}</span>
      </span>
      <Icon name="chevronRight" size={20} className="text-muted" />
    </Link>
  )
}
