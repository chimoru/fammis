import { format } from 'date-fns'
import { sv } from 'date-fns/locale'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext.ts'
import type { KidDeviceMode } from '../../auth/kidDevice.ts'
import PageHeader from '../../components/PageHeader.tsx'
import { Button, Card, ErrorText, TextField } from '../../components/ui.tsx'
import { registerKidDevice, useKidDevices, useKidLogins, useRevokeKidDevice } from '../../data/kids.ts'
import { useMembers } from '../../data/members.ts'
import { errorMessage } from '../../lib/errors.ts'
import { supabase } from '../../lib/supabase.ts'

// Settings → Kids' device: turn this device into a kids' device (single child or
// shared), and list/revoke the household's kids' devices.
export default function KidDevicesPage() {
  const { kidDevice } = useAuth()
  return (
    <>
      <PageHeader title="Barnens enhet" backTo="/installningar" />
      <div className="flex flex-col gap-4">
        {kidDevice ? <ThisDeviceIsKids /> : <MakeKidDevice />}
        <DeviceList />
      </div>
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
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold text-slate-900">Den här enheten</h2>
      <p className="text-slate-700">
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
  const { data: members = [], isLoading } = useMembers()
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
      await supabase.auth.signOut()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  if (isLoading) return <p className="text-slate-500">Laddar …</p>

  if (children.length === 0) {
    return (
      <Card>
        <p className="text-slate-700">
          Lägg till barnen under{' '}
          <Link to="/installningar/familj" className="text-teal-700 underline">
            Familj
          </Link>{' '}
          först.
        </p>
      </Card>
    )
  }

  const option = (value: KidDeviceMode, title: string, text: string) => (
    <label
      className={`flex cursor-pointer gap-3 rounded-xl p-3 ring-1 ${mode === value ? 'bg-teal-50 ring-2 ring-teal-600' : 'ring-slate-300'}`}
    >
      <input type="radio" name="mode" checked={mode === value} onChange={() => setMode(value)} className="mt-1" />
      <span>
        <span className="block font-medium text-slate-900">{title}</span>
        <span className="block text-sm text-slate-600">{text}</span>
      </span>
    </label>
  )

  return (
    <Card>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <h2 className="font-semibold text-slate-900">Gör den här enheten till barnens</h2>
        <p className="text-sm text-slate-600">
          Gör det här i appen på hemskärmen, på den iPad eller telefon som barnen ska använda. Du loggas ut här efteråt.
        </p>

        {option('single', '🧒 Ett barns enhet', 'Öppnas direkt på barnets sida. Ingen profilväljare och ingen PIN-kod.')}
        {option('shared', '👧👦 Delad enhet', 'Barnen väljer sin profil och skriver sin PIN-kod.')}

        {mode === 'single' ? (
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Vems enhet?
            <select
              value={childId}
              onChange={(e) => setChildId(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-base"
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
          <div className="rounded-xl bg-slate-50 p-3 text-sm">
            <p className="mb-1 font-medium text-slate-700">Visas i profilväljaren (har PIN-kod):</p>
            {childrenWithPin.length > 0 ? (
              <p className="text-slate-700">{childrenWithPin.map((c) => c.display_name).join(', ')}</p>
            ) : (
              <p className="text-amber-800">
                Inget barn har PIN-kod ännu. Sätt en under{' '}
                <Link to="/installningar/familj" className="underline">
                  Familj
                </Link>
                .
              </p>
            )}
            {childrenWithPin.length > 0 && childrenWithPin.length < children.length && (
              <p className="mt-1 text-slate-500">Barn utan PIN-kod syns inte.</p>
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
      <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">Barnens enheter</h2>
      <Card className="divide-y divide-slate-100 p-0">
        {devices.map((device) => {
          const child = members.find((m) => m.id === device.member_id)
          return (
            <div key={device.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block font-medium text-slate-900">
                  {device.name}
                  {device.id === kidDevice?.id && <span className="font-normal text-slate-500"> (den här)</span>}
                </span>
                <span className="block text-sm text-slate-500">
                  {child ? `${child.display_name}s enhet` : 'Delad'} ·{' '}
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
                className="text-sm text-red-700"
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
