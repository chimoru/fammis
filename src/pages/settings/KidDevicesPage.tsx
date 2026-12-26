import { format } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext.ts'
import type { KidDeviceMode } from '../../auth/kidDevice.ts'
import PageHeader from '../../components/PageHeader.tsx'
import { FieldsSkeleton, Handoff, RowsSkeleton, TextBone } from '../../components/Skeleton.tsx'
import { Button, Card, ErrorText, SectionTitle, TextField } from '../../components/ui.tsx'
import { registerKidDevice, useKidDevices, useKidLogins, useRevokeKidDevice } from '../../data/kids.ts'
import { useMembers } from '../../data/members.ts'
import { errorMessage } from '../../lib/errors.ts'
import { signOut } from '../../lib/supabase.ts'

// Settings → Kids' device: turn this device into a kids' device (single child or
// shared), and list/revoke the household's kids' devices.
export default function KidDevicesPage() {
  const { kidDevice } = useAuth()
  // The parts below use the same queries.
  const loading = [useMembers(), useKidLogins(), useKidDevices()].some((query) => query.isLoading)
  return (
    <>
      <PageHeader title="Barnens enhet" backTo="/installningar" />
      <Handoff
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-4">
            <FieldsSkeleton fields={4} />
            <section>
              <SectionTitle>
                <TextBone className="w-36" />
              </SectionTitle>
              <RowsSkeleton rows={2} trailing="h-3 w-16" />
            </section>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {kidDevice ? <ThisDeviceIsKids /> : <MakeKidDevice />}
          <DeviceList />
        </div>
      </Handoff>
    </>
  )
}

function ThisDeviceIsKids() {
  const { kidDevice, setKidDevice } = useAuth()
  const revoke = useRevokeKidDevice()

  function stop() {
    if (!window.confirm('Sluta använda den här enheten som barnens enhet?')) return
    revoke.mutate(kidDevice!.id, { onSettled: () => setKidDevice(null) })
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="text-lg font-bold tracking-tight">Den här enheten</h2>
      <p className="text-ink">
        Den här enheten är barnens ({kidDevice!.mode === 'single' ? 'ett barns enhet' : 'delad enhet'}). När du
        loggar ut visas barnens läge igen.
      </p>
      <ErrorText>{revoke.error && errorMessage(revoke.error)}</ErrorText>
      <Button variant="danger" onClick={stop} disabled={revoke.isPending}>
        Sluta vara barnens enhet
      </Button>
    </Card>
  )
}

/** Suggested device name: "Barnens iPad", "Barnens telefon" or "Barnens enhet". */
function defaultDeviceName(): string {
  const ua = navigator.userAgent
  // iPadOS reports itself as a Mac; touch support gives it away.
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Barnens iPad'
  if (/iPhone|Android.+Mobile/.test(ua)) return 'Barnens telefon'
  return 'Barnens enhet'
}

function MakeKidDevice() {
  const { setKidDevice } = useAuth()
  const { data: members = [] } = useMembers()
  const { data: logins } = useKidLogins()
  const children = members.filter((m) => m.role === 'child')
  const childrenWithPin = children.filter((c) => logins?.get(c.id)?.has_pin)

  const [mode, setMode] = useState<KidDeviceMode>('single')
  const [childId, setChildId] = useState('')
  const [name, setName] = useState(defaultDeviceName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedChild = children.find((c) => c.id === childId)
  const canSubmit = !!name.trim() && (mode === 'single' ? !!selectedChild : childrenWithPin.length > 0)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const message =
      mode === 'single'
        ? `Göra den här enheten till ${selectedChild?.display_name}s enhet? Du loggas ut här, och appen öppnas sedan direkt på ${selectedChild?.display_name}s sida.`
        : 'Göra den här enheten till en delad enhet? Du loggas ut här, och barnen väljer sin profil och skriver sin PIN-kod.'
    if (!window.confirm(message)) return

    setBusy(true)
    setError(null)
    try {
      const device = await registerKidDevice({
        mode,
        memberId: mode === 'single' ? childId : undefined,
        name: name.trim(),
      })
      setKidDevice({ id: device.id, token: device.token, mode: device.mode })
      await signOut()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  if (children.length === 0) {
    return (
      <Card>
        <p className="text-ink">
          Lägg till barnen under{' '}
          <Link to="/installningar/familj" className="font-semibold text-sage">
            Familj
          </Link>{' '}
          först.
        </p>
      </Card>
    )
  }

  const option = (value: KidDeviceMode, title: string, text: string) => (
    <label
      className={`flex cursor-pointer gap-3 rounded-2xl p-3.5 ring-1 ${mode === value ? 'bg-sage-soft ring-2 ring-sage' : 'ring-line-strong'}`}
    >
      <input type="radio" name="mode" checked={mode === value} onChange={() => setMode(value)} className="mt-1 h-4 w-4 shrink-0 accent-sage" />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </label>
  )

  return (
    <Card>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <h2 className="text-lg font-bold tracking-tight">Gör den här enheten till barnens</h2>
        <p className="text-sm text-muted">
          Gör det här i appen på hemskärmen, på den iPad eller telefon som barnen ska använda. Du loggas ut här efteråt.
        </p>

        {option('single', 'Ett barns enhet', 'Öppnas direkt på barnets sida. Ingen profilväljare och ingen PIN-kod.')}
        {option('shared', 'Delad enhet', 'Barnen väljer sin profil och skriver sin PIN-kod.')}

        {mode === 'single' ? (
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Vems enhet?
            <select
              value={childId}
              onChange={(e) => setChildId(e.target.value)}
              className="field w-full"
            >
              <option value="">Välj barn</option>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.avatar_emoji ? `${c.avatar_emoji} ` : ''}
                  {c.display_name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="rounded-xl bg-paper p-3 text-sm">
            <p className="mb-1 font-medium text-ink">Visas i profilväljaren (har PIN-kod):</p>
            {childrenWithPin.length > 0 ? (
              <p className="text-ink">{childrenWithPin.map((c) => c.display_name).join(', ')}</p>
            ) : (
              <p className="text-sun-ink">
                Inget barn har PIN-kod ännu. Sätt en under{' '}
                <Link to="/installningar/familj" className="font-semibold">
                  Familj
                </Link>
                .
              </p>
            )}
            {childrenWithPin.length > 0 && childrenWithPin.length < children.length && (
              <p className="mt-1 text-muted">Barn utan PIN-kod syns inte.</p>
            )}
          </div>
        )}

        <TextField label="Namn på enheten" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={!canSubmit || busy}>
          {busy ? 'Gör om …' : 'Gör till barnens enhet'}
        </Button>
      </form>
    </Card>
  )
}

function DeviceList() {
  const { kidDevice } = useAuth()
  const { data: devices, error } = useKidDevices()
  const { data: members = [] } = useMembers()
  const revoke = useRevokeKidDevice()

  if (error) return <ErrorText>{errorMessage(error)}</ErrorText>
  if (!devices || devices.length === 0) return null

  return (
    <section>
      <SectionTitle>Barnens enheter</SectionTitle>
      <Card className="divide-y divide-line">
        {devices.map((device) => {
          const child = members.find((m) => m.id === device.member_id)
          return (
            <div key={device.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block font-semibold">
                  {device.name}
                  {device.id === kidDevice?.id && <span className="font-normal text-muted"> (den här)</span>}
                </span>
                <span className="block text-sm text-muted">
                  {child ? `${child.display_name}s enhet` : 'Delad'},{' '}
                  {device.last_used_at
                    ? `senast använd ${format(new Date(device.last_used_at), 'd MMM HH:mm', { locale: sv })}`
                    : 'inte använd än'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Återkalla "${device.name}"? Barnen kan inte logga in där längre.`)) {
                    revoke.mutate(device.id)
                  }
                }}
                disabled={revoke.isPending}
                className="min-h-11 text-[15px] font-semibold text-danger"
              >
                Återkalla
              </button>
            </div>
          )
        })}
      </Card>
      <ErrorText>{revoke.error && errorMessage(revoke.error)}</ErrorText>
    </section>
  )
}
