// A kids' device keeps its device token in localStorage (PLAN.md 4, "Barnens enhet").
// In an installed home-screen app this storage belongs to the app itself.

const KID_DEVICE_KEY = 'fammis.kidDevice'
const ADULT_LOGIN_KEY = 'fammis.adultLogin'

export type KidDeviceMode = 'single' | 'shared'

export interface KidDevice {
  id: string
  token: string
  mode: KidDeviceMode
}

export function readKidDevice(): KidDevice | null {
  try {
    const value = JSON.parse(localStorage.getItem(KID_DEVICE_KEY) ?? 'null')
    return value?.token && value?.id ? (value as KidDevice) : null
  } catch {
    return null
  }
}

export function writeKidDevice(device: KidDevice | null): void {
  if (device) localStorage.setItem(KID_DEVICE_KEY, JSON.stringify(device))
  else localStorage.removeItem(KID_DEVICE_KEY)
}

/** An adult passed the question in AdultGate on a kids' device (this tab only). */
export function readAdultLogin(): boolean {
  return sessionStorage.getItem(ADULT_LOGIN_KEY) === '1'
}

export function writeAdultLogin(value: boolean): void {
  if (value) sessionStorage.setItem(ADULT_LOGIN_KEY, '1')
  else sessionStorage.removeItem(ADULT_LOGIN_KEY)
}
